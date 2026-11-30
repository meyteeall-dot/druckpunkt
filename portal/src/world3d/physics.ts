import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Surface } from './room';

export { RAPIER };
export const GRAVITY = 9.81;

/**
 * Rapier-Welt mit statischen Collidern für den Raum.
 * `surfacesOf` ordnet jedem statischen Collider die Flächen zu, die er trägt – damit lässt sich
 * die Kollision hinter einer Portalöffnung gezielt abschalten.
 */
export async function createPhysics(room: { surfaces: Surface[]; hulls: THREE.Vector3[][] }) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  const surfacesOf = new Map<number, Surface[]>();

  // Jede Fläche wird zu einer flachen Box direkt hinter der Ebene (Oberkante = sichtbare Fläche).
  const T = 0.25, q = new THREE.Quaternion(), p = new THREE.Vector3();
  for (const s of room.surfaces) {
    // shortcut: dunkle Felder liegen bisher nur 1 cm auf portalfähigen Flächen auf; eigener Collider
    // gäbe eine 1-cm-Stufe. Sobald es freistehende dunkle Flächen gibt, hier unterscheiden.
    if (!s.portalable) continue;
    s.mesh.getWorldQuaternion(q);
    p.copy(s.c).addScaledVector(s.n, -T);
    const col = world.createCollider(RAPIER.ColliderDesc.cuboid(s.w / 2, s.h / 2, T)
      .setTranslation(p.x, p.y, p.z).setRotation(q).setFriction(0.7));
    surfacesOf.set(col.handle, [s]);
  }
  room.hulls.forEach((pts, i) => {
    const d = RAPIER.ColliderDesc.convexHull(new Float32Array(pts.flatMap((v) => [v.x, v.y, v.z])));
    if (d) surfacesOf.set(world.createCollider(d.setFriction(0.7)).handle, room.surfaces.filter((s) => s.solid === i));
  });
  return { world, surfacesOf };
}
