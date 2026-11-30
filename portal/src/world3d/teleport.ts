import * as THREE from 'three';
import { portalRotation, portalTransform } from '../core/portalMath';
import { RAPIER } from './physics';
import { PORTAL, type Portal } from './portal';
import type { Thing, Things } from './objects';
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
 */
export class Teleporter {
  /** Letzter vorzeichenbehafteter Abstand des Zentrums zu jeder Portalebene (Index wie `portals`). */
  private side = new WeakMap<Thing, number[]>();
  /** Vor jedem Schritt berechnet: Collider eines Objekts → Flächen, deren Kollision gerade aus ist. */
  private open = new Map<number, Surface[]>();
  private v = new THREE.Vector3();

  constructor(private things: Things, private portals: [Portal, Portal],
              private surfacesOf: Map<number, Surface[]>, private onTeleport: (t: Thing) => void) {}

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
    const placed = this.portals.filter((p) => p.placed);
    if (placed.length < 2) return;
    for (const [handle, t] of this.things.byCollider) {
      if (!t.dynamic) continue;
      const surfs = placed.filter((p) => this.inTunnel(t, p)).map((p) => p.surface!);
      if (surfs.length) this.open.set(handle, surfs);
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
    this.onTeleport(t);
  }

  private clampSpeed(t: Thing) {
    const v = t.body.linvel(), s = Math.hypot(v.x, v.y, v.z);
    if (s > MAX_SPEED) t.body.setLinvel({ x: (v.x * MAX_SPEED) / s, y: (v.y * MAX_SPEED) / s, z: (v.z * MAX_SPEED) / s }, true);
  }
}
