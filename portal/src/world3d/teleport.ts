import * as THREE from 'three';
import { portalRotation, portalTransform } from '../core/portalMath';
import { RAPIER } from './physics';
import { PORTAL, type Portal } from './portal';
import { colliderFor, radiusOf, type Thing, type Things } from './objects';
import type { Surface } from './room';

const MAX_SPEED = 30;   // Endgeschwindigkeit (m/s) – sonst wird der Endlosfall unendlich schnell
const REACH = 1.2;      // so weit vor der Öffnung (m) gilt ein Objekt schon als "im Portal"
const DEPTH = 2;        // so weit hinter der Ebene (m) bleibt die Wand abgeschaltet

/**
 * Teleport mit Impulserhaltung.
 * 1. Physik-Hook: Solange das Zentrum eines Objekts im Portal-Tunnel liegt (Ellipse, kurz vor bis
 *    hinter der Ebene), kollidiert es nicht mit der Fläche hinter der Öffnung – es kann eintauchen.
 * 2. Nach jedem Schritt: Hat das Zentrum die Portalebene von vorn nach hinten gekreuzt, werden Position,
 *    Rotation, lineare und Winkelgeschwindigkeit mit der Portal-Transformation umgerechnet.
 * 3. Ragt ein Objekt durch eine Portalebene, bekommt es auf der Gegenseite einen Zwilling:
 *    Klon-Mesh (sichtbar) + kinematischer Geister-Körper (andere Objekte stoßen dort an).
 */
export class Teleporter {
  /** Letzter vorzeichenbehafteter Abstand des Zentrums zu jeder Portalebene (Index wie `portals`). */
  private side = new WeakMap<Thing, number[]>();
  /** Vor jedem Schritt berechnet: Collider eines Objekts → Flächen, deren Kollision gerade aus ist. */
  private open = new Map<number, Surface[]>();
  private v = new THREE.Vector3();
  private twins = new Map<Thing, { body: RAPIER.RigidBody; mesh: THREE.Mesh; from: Portal }>();

  constructor(private things: Things, private portals: [Portal, Portal],
              private surfacesOf: Map<number, Surface[]>, private world: RAPIER.World,
              private scene: THREE.Scene, private onTeleport: (t: Thing) => void) {}

  /** Lokale Koordinaten eines Punkts im Portalsystem (z = Abstand vor der Öffnung). */
  private local(p: Portal, pos: THREE.Vector3) {
    return p.group.worldToLocal(this.v.copy(pos));
  }

  private inOpening(l: THREE.Vector3) {
    return (l.x / PORTAL.hw) ** 2 + (l.y / PORTAL.hh) ** 2 < 1;
  }

  private inTunnel(t: Thing, p: Portal) {
    const tr = t.body.translation();
    const l = this.local(p, this.v.set(tr.x, tr.y, tr.z));
    return l.z < REACH && l.z > -DEPTH && this.inOpening(l);
  }

  /** Vor jedem world.step(): welche Objekte stecken gerade in welchem Portal-Tunnel? */
  beforeStep() {
    this.open.clear();
    const live = this.portals.every((p) => p.placed);
    if (live) {
      for (const [handle, t] of this.things.byCollider) {
        if (!t.dynamic) continue;
        const surfs = this.portals.filter((p) => this.inTunnel(t, p)).map((p) => p.surface!);
        if (surfs.length) this.open.set(handle, surfs);
      }
    }
    this.updateTwins(live);
  }

  /** Welches Portal durchragt ein Objekt gerade (Umkugel schneidet die Ebene, Zentrum in der Öffnung)? */
  private crossing(t: Thing): Portal | null {
    const tr = t.body.translation(), r = radiusOf(t.kind);
    for (const p of this.portals) {
      const l = this.local(p, this.v.set(tr.x, tr.y, tr.z));
      if (Math.abs(l.z) < r && this.inOpening(l)) return p;
    }
    return null;
  }

  private other(p: Portal) { return this.portals[0] === p ? this.portals[1] : this.portals[0]; }

  /** Pose eines Körpers, durch das Portal `from` auf die andere Seite abgebildet. */
  private mirrored(t: Thing, from: Portal) {
    const tr = t.body.translation(), r = t.body.rotation();
    const m = new THREE.Matrix4().compose(new THREE.Vector3(tr.x, tr.y, tr.z),
      new THREE.Quaternion(r.x, r.y, r.z, r.w), new THREE.Vector3(1, 1, 1))
      .premultiply(portalTransform(from.group.matrixWorld, this.other(from).group.matrixWorld));
    const pos = new THREE.Vector3(), rot = new THREE.Quaternion();
    m.decompose(pos, rot, new THREE.Vector3());
    return { pos, rot };
  }

  /** Geister-Körper anlegen, nachführen, entfernen. */
  private updateTwins(live: boolean) {
    for (const [t, tw] of this.twins) {
      const from = live && this.things.alive(t) ? this.crossing(t) : null;
      if (from !== tw.from) this.dropTwin(t);
    }
    if (!live) return;
    for (const t of this.things.list) {
      if (!t.dynamic) continue;
      const from = this.crossing(t);
      if (!from) continue;
      const { pos, rot } = this.mirrored(t, from);
      const tw = this.twins.get(t);
      if (tw) {
        tw.body.setNextKinematicTranslation(pos);
        tw.body.setNextKinematicRotation(rot);
        continue;
      }
      // Kinematisch: schiebt Objekte auf der Austrittsseite weg, kollidiert nicht mit der Wand, in der er steckt.
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(pos.x, pos.y, pos.z).setRotation(rot));
      this.world.createCollider(colliderFor(t.kind), body);
      const mesh = new THREE.Mesh(t.mesh.geometry, t.mesh.material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
      this.twins.set(t, { body, mesh, from });
    }
  }

  private dropTwin(t: Thing) {
    const tw = this.twins.get(t);
    if (!tw) return;
    this.world.removeRigidBody(tw.body);
    this.scene.remove(tw.mesh);
    this.twins.delete(t);
  }

  /** Jedes Bild: Klon-Meshes exakt auf die gespiegelte Pose des Originals setzen. */
  syncClones() {
    for (const [t, tw] of this.twins) {
      if (!this.things.alive(t)) { this.dropTwin(t); continue; }
      tw.mesh.matrix.compose(t.mesh.position, t.mesh.quaternion, new THREE.Vector3(1, 1, 1))
        .premultiply(portalTransform(tw.from.group.matrixWorld, this.other(tw.from).group.matrixWorld));
      tw.mesh.matrixWorldNeedsUpdate = true;
    }
  }

  /** Rapier ruft Hooks nur in stepWithEvents auf – daher eine (sich selbst leerende) Queue mitgeben. */
  readonly events = new RAPIER.EventQueue(true);

  /**
   * Für world.step(): Kontakte Objekt ↔ Fläche hinter einer Portalöffnung verwerfen.
   * Läuft mitten im Physikschritt – darf daher Rapier nicht abfragen, nur nachschlagen.
   */
  readonly hooks: RAPIER.PhysicsHooks = {
    filterContactPair: (c1, c2) => {
      const open = this.open.get(c1) ?? this.open.get(c2);
      const surfs = this.surfacesOf.get(c1) ?? this.surfacesOf.get(c2);
      if (open && surfs && open.some((s) => surfs.includes(s))) return null;
      return RAPIER.SolverFlags.COMPUTE_IMPULSE;
    },
    filterIntersectionPair: () => true,
  };

  /** Nach jedem Physikschritt aufrufen. */
  afterStep() {
    const [a, b] = this.portals;
    const live = a.placed && b.placed;
    for (const t of this.things.list) {
      if (!t.dynamic) continue;
      const tr = t.body.translation();
      const pos = new THREE.Vector3(tr.x, tr.y, tr.z);
      const prev = this.side.get(t);
      let jumped = false;
      if (live && prev) {
        for (let i = 0; i < 2 && !jumped; i++) {
          const p = this.portals[i], l = this.local(p, pos);
          // Von vorn (z > 0) durch die Öffnung nach hinten (z ≤ 0) → hinüber.
          if (prev[i] > 0 && l.z <= 0 && this.inOpening(l)) {
            this.teleport(t, p, this.portals[1 - i]);
            const n = t.body.translation();
            pos.set(n.x, n.y, n.z);
            jumped = true;
          }
        }
      }
      this.side.set(t, this.portals.map((p) => (p.placed ? this.local(p, pos).z : 1)));
      this.clampSpeed(t);
    }
  }

  private teleport(t: Thing, from: Portal, to: Portal) {
    const M = portalTransform(from.group.matrixWorld, to.group.matrixWorld);
    const R = portalRotation(M);
    const b = t.body;
    const p = b.translation(), r = b.rotation(), v = b.linvel(), w = b.angvel();
    const np = new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(M);
    const nr = new THREE.Quaternion(r.x, r.y, r.z, r.w).premultiply(R);
    const nv = new THREE.Vector3(v.x, v.y, v.z).applyQuaternion(R); // "Speedy thing goes in, speedy thing comes out"
    const nw = new THREE.Vector3(w.x, w.y, w.z).applyQuaternion(R);
    b.setTranslation(np, true);
    b.setRotation(nr, true);
    b.setLinvel(nv, true);
    b.setAngvel(nw, true);
    this.dropTwin(t); // Zwilling wechselt die Seite und entsteht im nächsten Schritt neu
    this.onTeleport(t);
  }

  private clampSpeed(t: Thing) {
    const v = t.body.linvel(), s = Math.hypot(v.x, v.y, v.z);
    if (s > MAX_SPEED) t.body.setLinvel({ x: (v.x * MAX_SPEED) / s, y: (v.y * MAX_SPEED) / s, z: (v.z * MAX_SPEED) / s }, true);
  }
}
