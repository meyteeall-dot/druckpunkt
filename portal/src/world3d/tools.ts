import * as THREE from 'three';
import { state } from '../core/state';
import { toast } from '../ui/toast';
import type { BirdCamera } from './camera';
import { GRAVITY } from './physics';
import { isDynamic, MAX_THINGS, type Thing, type Things } from './objects';
import type { Surface } from './room';

const LIFT = 1.5;          // so weit hebt Greifen ein Objekt an (m)
const SPRING_W = 18;       // Eigenfrequenz der Greiffeder (rad/s), kritisch gedämpft
const MAX_THROW = 30;      // m/s
const DOUBLE_TAP_MS = 350;

interface Held {
  thing: Thing;
  /** Greifpunkt im Körpersystem (dynamisch) bzw. Versatz Körper − Bodenpunkt (Bauteil). */
  local: THREE.Vector3;
  plane: THREE.Plane;
  target: THREE.Vector3;
  /** Zielpositionen der letzten ~100 ms für die Wurfgeschwindigkeit. */
  trail: { t: number; p: THREE.Vector3 }[];
}

/**
 * Werkzeug-Logik. Die Eingabe fragt zuerst `down()`; liefert das true, gehört die Geste dem Werkzeug,
 * sonst der Kamera. Ein Klick ohne Bewegung auf leerer Fläche kommt als `tap()`.
 */
export class Tools {
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private held: Held | null = null;
  private lastTap = { t: 0, thing: null as Thing | null };

  constructor(private cam: BirdCamera, private things: Things, private surfaces: Surface[]) {}

  private aim(x: number, y: number) {
    this.ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.cam.camera);
  }

  private pickThing(x: number, y: number) {
    this.aim(x, y);
    const hit = this.ray.intersectObjects(this.things.list.map((t) => t.mesh), false)[0];
    return hit ? { thing: hit.object.userData.thing as Thing, point: hit.point } : null;
  }

  /** Nächster Treffer auf Objekt oder sichtbarer Raumfläche (ausgeblendete Wände zählen nicht). */
  private pickAny(x: number, y: number) {
    this.aim(x, y);
    const targets = [
      ...this.things.list.map((t) => t.mesh),
      ...this.surfaces.filter((s) => s.mesh.material.opacity > 0.5).map((s) => s.mesh),
    ];
    const hit = this.ray.intersectObjects(targets, false)[0];
    if (!hit?.face) return null;
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    return { point: hit.point, normal: n };
  }

  down(x: number, y: number): boolean {
    if (state.tool !== 'grab') return false;
    const hit = this.pickThing(x, y);
    if (!hit) return false;
    const { thing, point } = hit;
    const b = thing.body;

    if (thing.dynamic) {
      const inv = this.bodyMatrix(thing).invert();
      const target = point.clone().setY(point.y + LIFT);
      this.held = { thing, local: point.clone().applyMatrix4(inv), target,
        plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -target.y), trail: [] };
      b.setAngularDamping(5); // kein Kreiseln am Greifpunkt
      b.wakeUp();
    } else {
      // Bauteil: auf der Ebene seiner Unterkante verschieben, Greifversatz merken.
      const base = b.translation().y;
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -base);
      const onPlane = this.ray.ray.intersectPlane(plane, new THREE.Vector3()) ?? point;
      const t = b.translation();
      this.held = { thing, local: new THREE.Vector3(t.x, t.y, t.z).sub(onPlane), target: onPlane, plane, trail: [] };
    }
    return true;
  }

  move(x: number, y: number) {
    const h = this.held;
    if (!h) return;
    this.aim(x, y);
    const p = this.ray.ray.intersectPlane(h.plane, new THREE.Vector3());
    if (!p) return;
    h.target.copy(p);
    if (!h.thing.dynamic) {
      const n = p.add(h.local);
      h.thing.body.setNextKinematicTranslation({ x: n.x, y: n.y, z: n.z });
    }
    const now = performance.now();
    h.trail.push({ t: now, p: h.target.clone() });
    while (h.trail.length > 2 && now - h.trail[0].t > 100) h.trail.shift();
  }

  up(moved: boolean) {
    const h = this.held;
    this.held = null;
    if (!h) return;
    const { thing } = h;
    if (!thing.dynamic) {
      if (!moved) this.rotatePart(thing);
      return;
    }
    thing.body.setAngularDamping(0.05);
    if (!moved) {
      // Doppeltipp auf ein Objekt: Kamera folgt ihm.
      const now = performance.now();
      if (this.lastTap.thing === thing && now - this.lastTap.t < DOUBLE_TAP_MS) {
        this.cam.follow(() => (this.things.alive(thing) ? thing.mesh.position : null));
        toast('Kamera folgt · verschieben beendet');
      }
      this.lastTap = { t: now, thing };
      return;
    }
    // Loslassen = werfen mit der Wischgeschwindigkeit der letzten ~100 ms.
    const a = h.trail[0], z = h.trail[h.trail.length - 1];
    if (a && z && z.t - a.t > 10 && performance.now() - z.t < 80) {
      const v = z.p.clone().sub(a.p).divideScalar((z.t - a.t) / 1000).clampLength(0, MAX_THROW);
      thing.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
    }
  }

  /** Mausrad während des Haltens: Höhe ändern. */
  wheel(dy: number): boolean {
    const h = this.held;
    if (!h?.thing.dynamic) return false;
    h.plane.constant = Math.min(-0.3, Math.max(-6.5, h.plane.constant + dy * 0.004));
    h.target.y = -h.plane.constant;
    return true;
  }

  tap(x: number, y: number, button: number) {
    if (button !== 0) return; // Rechtsklick: oranges Portal ab Meilenstein 3
    if (state.tool === 'delete') {
      const hit = this.pickThing(x, y);
      if (hit) this.things.remove(hit.thing);
    } else if (state.tool === 'spawn') {
      this.spawnAt(x, y);
    } else {
      this.cam.follow(null);
    }
  }

  private spawnAt(x: number, y: number) {
    const hit = this.pickAny(x, y);
    if (!hit) return;
    const kind = state.spawnKind;
    let pos: THREE.Vector3;
    if (isDynamic(kind)) {
      pos = hit.point.clone().addScaledVector(hit.normal, 0.6);
      pos.y += 1.2; // aus etwas Höhe fallen lassen
    } else {
      if (hit.normal.y < 0.7) { toast('Bauteile nur auf ebene Flächen stellen'); return; }
      pos = hit.point.clone();
    }
    // Bauteile zur Kamera ausrichten (auf 45° gerastet), damit Rampen "vom Betrachter weg" steigen.
    const yaw = Math.round(this.cam.yaw / (Math.PI / 4)) * (Math.PI / 4);
    if (!this.things.spawn(kind, pos, yaw)) toast(`Objektlimit erreicht (${MAX_THINGS}). Lösche zuerst etwas.`);
  }

  private rotatePart(t: Thing) {
    const r = t.body.rotation();
    const q = new THREE.Quaternion(r.x, r.y, r.z, r.w)
      .premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4));
    t.body.setNextKinematicRotation(q);
  }

  private bodyMatrix(t: Thing) {
    const p = t.body.translation(), r = t.body.rotation();
    return new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z),
      new THREE.Quaternion(r.x, r.y, r.z, r.w), new THREE.Vector3(1, 1, 1));
  }

  /** Vor jedem Physikschritt: kritisch gedämpfte Feder zieht den Greifpunkt zum Ziel. */
  beforeStep(dt: number) {
    const h = this.held;
    if (!h?.thing.dynamic || dt <= 0) return;
    const b = h.thing.body;
    const anchor = h.local.clone().applyMatrix4(this.bodyMatrix(h.thing));
    const v = b.linvel();
    const w = SPRING_W, m = b.mass();
    const a = h.target.clone().sub(anchor).multiplyScalar(w * w)
      .sub(new THREE.Vector3(v.x, v.y, v.z).multiplyScalar(2 * w));
    a.y += GRAVITY; // Schwerkraft ausgleichen, sonst hängt das Objekt durch
    b.applyImpulseAtPoint({ x: a.x * m * dt, y: a.y * m * dt, z: a.z * m * dt }, anchor, true);
  }
}
