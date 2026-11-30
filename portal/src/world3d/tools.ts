import * as THREE from 'three';
import { state } from '../core/state';
import { toast } from '../ui/toast';
import type { BirdCamera } from './camera';
import { GRAVITY } from './physics';
import { isDynamic, MAX_THINGS, type Thing, type Things } from './objects';
import type { Surface } from './room';
import { fitPortal, type Portal, type PortalColor } from './portal';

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
  private lastTap = { t: 0, what: null as unknown };
  private dragPortal: Portal | null = null;
  private downAt = { x: 0, y: 0 };

  constructor(private cam: BirdCamera, private things: Things, private surfaces: Surface[],
              private portals: Record<PortalColor, Portal>) {}

  /** Gleiches Ziel zweimal kurz hintereinander angetippt? */
  private doubleTap(what: unknown) {
    const now = performance.now(), hit = this.lastTap.what === what && now - this.lastTap.t < DOUBLE_TAP_MS;
    this.lastTap = { t: hit ? 0 : now, what };
    return hit;
  }

  private aim(x: number, y: number) {
    this.ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.cam.camera);
  }

  private pickThing(x: number, y: number) {
    this.aim(x, y);
    const hit = this.ray.intersectObjects(this.things.list.map((t) => t.mesh), false)[0];
    return hit ? { thing: hit.object.userData.thing as Thing, point: hit.point } : null;
  }

  /**
   * Nächster Treffer auf sichtbarer Raumfläche (ausgeblendete Wände zählen nicht), optional auch auf
   * Objekten. `surface` ist null, wenn ein Objekt getroffen wurde.
   */
  private pickAny(x: number, y: number, withThings = true) {
    this.aim(x, y);
    const targets = [
      ...(withThings ? this.things.list.map((t) => t.mesh) : []),
      ...this.surfaces.filter((s) => s.mesh.material.opacity > 0.5).map((s) => s.mesh),
    ];
    const hit = this.ray.intersectObjects(targets, false)[0];
    if (!hit?.face) return null;
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    const surface = this.surfaces.find((s) => s.mesh === hit.object) ?? null;
    return { point: hit.point, normal: n, surface, distance: hit.distance };
  }

  private pickPortal(x: number, y: number) {
    this.aim(x, y);
    const discs = Object.values(this.portals).filter((p) => p.placed).map((p) => p.disc);
    const hit = this.ray.intersectObjects(discs, false)[0];
    return hit ? { portal: hit.object.userData.portal as Portal, distance: hit.distance } : null;
  }

  /**
   * Portal auf die angetippte Fläche setzen. Wände: Oberkante zeigt nach oben;
   * Boden/Decke: Oberkante zeigt vom Betrachter weg, damit das Portal "aufrecht" wirkt.
   */
  private placePortal(color: PortalColor, x: number, y: number, quiet = false) {
    let hit = this.pickAny(x, y, !quiet);
    if (hit && state.ceiling && !quiet) hit = this.ceilingAbove(hit.point);
    if (!hit?.surface) return;
    if (!hit.surface.portalable) { if (!quiet) toast('Diese Fläche nimmt keine Portale an'); return; }
    const up = Math.abs(hit.normal.y) > 0.5
      ? new THREE.Vector3(-Math.sin(this.cam.yaw), 0, -Math.cos(this.cam.yaw))
      : new THREE.Vector3(0, 1, 0);
    const portal = this.portals[color], other = this.portals[color === 'blue' ? 'orange' : 'blue'];
    const fit = fitPortal(hit.surface, hit.point, up, other, this.surfaces);
    if (!fit) { if (!quiet) toast('Hier ist kein Platz für ein Portal'); return; }
    portal.place(hit.surface, fit.u, fit.v, fit.roll, !quiet);
  }

  /** Erste nach unten zeigende Fläche senkrecht über einem Punkt (Decke), auch wenn sie ausgeblendet ist. */
  private ceilingAbove(p: THREE.Vector3) {
    const r = new THREE.Raycaster(p.clone().setY(p.y + 0.01), new THREE.Vector3(0, 1, 0));
    for (const h of r.intersectObjects(this.surfaces.map((s) => s.mesh), false)) {
      const surface = this.surfaces.find((s) => s.mesh === h.object)!;
      if (surface.n.y < -0.5) return { point: h.point, normal: surface.n.clone(), surface, distance: h.distance };
    }
    return null;
  }

  down(x: number, y: number): boolean {
    if (state.tool === 'spawn') return false;
    // Portale lassen sich mit Greifen- und Portalwerkzeugen ziehen (und mit Löschen antippen).
    this.downAt = { x, y };
    const ph = this.pickPortal(x, y);
    const th = state.tool === 'grab' ? this.pickThing(x, y) : null;
    if (ph && (!th || ph.distance < this.ray.ray.origin.distanceTo(th.point))) {
      this.dragPortal = ph.portal;
      return true;
    }
    if (state.tool !== 'grab' || !th) return false;
    const hit = th;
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
    if (this.dragPortal) { this.placePortal(this.dragPortal.color, x, y, true); return; }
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
    const dp = this.dragPortal;
    this.dragPortal = null;
    if (dp) {
      if (moved) return;
      if (state.tool === 'delete') dp.remove();
      // Portalwerkzeug: Tipp auf ein Portal setzt trotzdem (z. B. Deckenportal genau über dem Bodenportal).
      else if (state.tool === 'blue' || state.tool === 'orange') this.placePortal(state.tool, this.downAt.x, this.downAt.y);
      else if (this.doubleTap(dp)) {
        // Doppeltipp: durchs Portal sehen bzw. zurück zur Übersicht.
        if (this.cam.peeking) this.cam.unpeek(); else this.cam.peek(dp.center, dp.normal);
      }
      return;
    }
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
      if (this.doubleTap(thing)) {
        this.cam.unpeek();
        this.cam.follow(() => (this.things.alive(thing) ? thing.mesh.position : null));
        toast('Kamera folgt · verschieben beendet');
      }
      return;
    }
    // Loslassen = werfen mit der Wischgeschwindigkeit der letzten ~100 ms.
    const v = this.swipeVelocity(h);
    if (v) thing.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
  }

  /** Wischgeschwindigkeit der letzten ~100 ms; null, wenn der Finger gerade stillsteht. */
  private swipeVelocity(h: Held) {
    const a = h.trail[0], z = h.trail[h.trail.length - 1];
    if (!a || !z || z.t - a.t <= 10 || performance.now() - z.t >= 80) return null;
    return z.p.clone().sub(a.p).divideScalar((z.t - a.t) / 1000).clampLength(0, MAX_THROW);
  }

  /** Für die Flugbahn-Vorschau: gehaltener Körper + Geschwindigkeit, die er beim Loslassen hätte. */
  heldThrow() {
    const h = this.held;
    if (!h?.thing.dynamic) return null;
    const b = h.thing.body, t = b.translation(), lv = b.linvel();
    return { body: b, pos: new THREE.Vector3(t.x, t.y, t.z),
      vel: this.swipeVelocity(h) ?? new THREE.Vector3(lv.x, lv.y, lv.z) };
  }

  /** Gehaltenes Objekt ist durch ein Portal gefallen: loslassen (die Feder zöge es sonst zurück). */
  drop(t: Thing) {
    if (this.held?.thing !== t) return;
    t.body.setAngularDamping(0.05);
    this.held = null;
  }

  /** Mausrad während des Haltens: Höhe ändern. */
  wheel(dy: number): boolean {
    const h = this.held;
    if (!h?.thing.dynamic) return false;
    h.plane.constant = Math.min(-0.3, Math.max(-6.5, h.plane.constant + dy * 0.004));
    h.target.y = -h.plane.constant;
    return true;
  }

  /** Tipp/Klick ohne Bewegung. Rechtsklick = immer oranges Portal; Maus-Linksklick mit Greifen = blaues. */
  tap(x: number, y: number, button: number, mouse: boolean) {
    if (button === 2) { this.placePortal('orange', x, y); return; }
    if (button !== 0) return;
    if (state.tool === 'blue' || state.tool === 'orange') {
      this.placePortal(state.tool, x, y);
    } else if (state.tool === 'delete') {
      const hit = this.pickThing(x, y);
      if (hit) this.things.remove(hit.thing);
    } else if (state.tool === 'spawn') {
      this.spawnAt(x, y);
    } else if (mouse) {
      this.placePortal('blue', x, y);
    } else {
      this.cam.follow(null);
      this.cam.unpeek();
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
