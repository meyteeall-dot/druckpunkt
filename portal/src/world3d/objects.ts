import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { RAPIER } from './physics';
import type { Kind } from '../core/state';

export const MAX_THINGS = 60;

/** Ein Sandbox-Objekt: Physikkörper + Mesh. Dynamisch (Würfel, Kugel) oder kinematisch (Bauteile). */
export interface Thing {
  kind: Kind;
  dynamic: boolean;
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Keil mit Ursprung unten mittig, Schräge steigt nach -Z. */
const wedgePts = (w: number, len: number, h: number) =>
  [-w / 2, w / 2].flatMap((x) => [V(x, 0, len / 2), V(x, 0, -len / 2), V(x, h, -len / 2)]);

const MAT = {
  cube: new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.55 }),
  sphere: new THREE.MeshStandardMaterial({ color: 0x2c3340, roughness: 0.3, metalness: 0.2 }),
  part: new THREE.MeshStandardMaterial({ color: 0xf1f3f6, roughness: 0.85, flatShading: true }),
};

/** Geometrie + Collider-Beschreibung je Objektart (Geometrien werden geteilt). */
const BLUEPRINT: Record<Kind, { geo: THREE.BufferGeometry; mat: THREE.Material; dynamic: boolean;
  collider: () => RAPIER.ColliderDesc }> = (() => {
  const ramp = wedgePts(2.5, 4, 1.2), slope = wedgePts(2.5, 2, 2);
  const hull = (pts: THREE.Vector3[]) => () =>
    RAPIER.ColliderDesc.convexHull(new Float32Array(pts.flatMap((p) => [p.x, p.y, p.z])))!;
  return {
    cube: { geo: new RoundedBoxGeometry(0.8, 0.8, 0.8, 3, 0.07), mat: MAT.cube, dynamic: true,
      collider: () => RAPIER.ColliderDesc.cuboid(0.4, 0.4, 0.4).setFriction(0.6) },
    sphere: { geo: new THREE.SphereGeometry(0.45, 32, 16), mat: MAT.sphere, dynamic: true,
      collider: () => RAPIER.ColliderDesc.ball(0.45).setRestitution(0.35).setFriction(0.4) },
    ramp: { geo: new ConvexGeometry(ramp), mat: MAT.part, dynamic: false, collider: hull(ramp) },
    slope: { geo: new ConvexGeometry(slope), mat: MAT.part, dynamic: false, collider: hull(slope) },
    block: { geo: new THREE.BoxGeometry(3, 1.2, 3).translate(0, 0.6, 0), mat: MAT.part, dynamic: false,
      collider: () => RAPIER.ColliderDesc.cuboid(1.5, 0.6, 1.5).setTranslation(0, 0.6, 0) },
  };
})();

export const isDynamic = (k: Kind) => BLUEPRINT[k].dynamic;
/** Neue Collider-Beschreibung derselben Form (für Geister-Körper auf der anderen Portalseite). */
export const colliderFor = (k: Kind) => BLUEPRINT[k].collider();
/** Radius der Umkugel (m): ab diesem Abstand zur Portalebene ragt nichts mehr hindurch. */
export const radiusOf = (k: Kind) => {
  const g = BLUEPRINT[k].geo;
  if (!g.boundingSphere) g.computeBoundingSphere();
  return g.boundingSphere!.radius;
};

export class Things {
  readonly list: Thing[] = [];
  /** Collider-Handle → Objekt (für die Physik-Hooks). */
  readonly byCollider = new Map<number, Thing>();

  constructor(private scene: THREE.Scene, private world: RAPIER.World) {}

  /** null, wenn das Objektlimit erreicht ist. */
  spawn(kind: Kind, pos: THREE.Vector3, yaw = 0): Thing | null {
    if (this.list.length >= MAX_THINGS) return null;
    const bp = BLUEPRINT[kind];
    const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw);
    // Bauteile sind kinematisch: schwerelos, verschiebbar, schieben dynamische Objekte korrekt weg.
    const desc = (bp.dynamic ? RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true)
                             : RAPIER.RigidBodyDesc.kinematicPositionBased())
      .setTranslation(pos.x, pos.y, pos.z).setRotation(q);
    const body = this.world.createRigidBody(desc);
    // Dynamische Objekte melden ihre Kontakte an die Portal-Hooks (Wand hinter dem Portal abschalten).
    const cd = bp.collider();
    if (bp.dynamic) cd.setActiveHooks(RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS);
    const col = this.world.createCollider(cd, body);

    const mesh = new THREE.Mesh(bp.geo, bp.mat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.copy(pos);
    mesh.quaternion.copy(q);
    this.scene.add(mesh);

    const t: Thing = { kind, dynamic: bp.dynamic, body, mesh };
    mesh.userData.thing = t;
    this.list.push(t);
    this.byCollider.set(col.handle, t);
    return t;
  }

  remove(t: Thing) {
    const i = this.list.indexOf(t);
    if (i < 0) return;
    this.list.splice(i, 1);
    for (let c = 0; c < t.body.numColliders(); c++) this.byCollider.delete(t.body.collider(c).handle);
    this.world.removeRigidBody(t.body);
    this.scene.remove(t.mesh); // Geometrie/Material sind geteilt, kein dispose
  }

  clear() { [...this.list].forEach((t) => this.remove(t)); }

  /** Mesh-Transformation aus der Physik übernehmen; aus der Welt Gefallenes entfernen. */
  sync() {
    for (const t of [...this.list]) {
      const p = t.body.translation();
      if (p.y < -30) { this.remove(t); continue; }
      t.mesh.position.set(p.x, p.y, p.z);
      const r = t.body.rotation();
      t.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  alive(t: Thing) { return this.list.includes(t); }
}
