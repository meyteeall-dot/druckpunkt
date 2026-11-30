// Selbsttest der Portal-Mathematik: `npm run check`
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { portalTransform, portalRotation, obliqueProjection, frame2d, angle2d } from '../src/core/portalMath.ts';
import { fitPortal, PORTAL } from '../src/world3d/portal.ts';

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const nearV = (a: THREE.Vector3, b: THREE.Vector3) => { near(a.x, b.x); near(a.y, b.y); near(a.z, b.z); };

// Portal A: Boden bei (0,0,0), Normale +Y. Portal B: Wand bei (5,2,0), Normale −X.
const pose = (pos: THREE.Vector3, n: THREE.Vector3, up: THREE.Vector3) => {
  const r = new THREE.Vector3().crossVectors(up, n);
  return new THREE.Matrix4().makeBasis(r, up, n).setPosition(pos);
};
const A = pose(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1));
const B = pose(new THREE.Vector3(5, 2, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0));
const M = portalTransform(A, B);

// 1) Portalzentrum A → Portalzentrum B.
nearV(new THREE.Vector3(0, 0, 0).applyMatrix4(M), new THREE.Vector3(5, 2, 0));
// 2) Punkt 1 m vor A landet 1 m HINTER B (in der Wand) – so sieht die virtuelle Kamera hindurch.
nearV(new THREE.Vector3(0, 1, 0).applyMatrix4(M), new THREE.Vector3(6, 2, 0));
// 3) Fallgeschwindigkeit in A hinein (−Y) wird zu Geschwindigkeit aus B heraus (−X): Impulserhaltung.
nearV(new THREE.Vector3(0, -7, 0).applyQuaternion(portalRotation(M)), new THREE.Vector3(-7, 0, 0));
// 4) Hin und zurück ergibt die Identität.
const back = portalTransform(B, A).multiply(M);
assert.ok(back.equals(new THREE.Matrix4()) || back.elements.every((v, i) => Math.abs(v - new THREE.Matrix4().elements[i]) < 1e-9));

// 5) Oblique Clipping: ein Punkt auf der Clip-Ebene liegt nach der Projektion auf NDC z = −1.
for (const cam of [new THREE.PerspectiveCamera(40, 1.5, 0.1, 400), new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 400)]) {
  cam.position.set(0, 3, 10); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, 4));
  const pv = plane.clone().applyMatrix4(cam.matrixWorldInverse);
  const P = obliqueProjection(cam.projectionMatrix.clone(), new THREE.Vector4(pv.normal.x, pv.normal.y, pv.normal.z, pv.constant));
  const onPlane = new THREE.Vector4(1, 0.5, 4, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(P);
  near(onPlane.z / onPlane.w, -1, 1e-4);
  const before = new THREE.Vector4(0, 0, 3, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(P);
  assert.ok(before.z / before.w > -1, 'sichtbarer Punkt hinter der Ebene muss erhalten bleiben');
  const cut = new THREE.Vector4(0, 0, 5, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(P);
  assert.ok(cut.z / cut.w < -1, 'Punkt vor der Ebene (Kameraseite) muss weggeschnitten werden');
}

// 6) Platzprüfung: Fläche 4 × 3 m (Wand, Normale +Z). Treffer am Rand → Ellipse nach innen geschoben.
const wall = (w: number, h: number, portalable = true, z = 0) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h));
  mesh.position.z = z; mesh.updateMatrixWorld();
  return { mesh, w, h, portalable, fade: null, n: new THREE.Vector3(0, 0, 1), c: new THREE.Vector3(0, 0, z) } as any;
};
const s1 = wall(4, 3), none = { surface: null } as any, up = new THREE.Vector3(0, 1, 0);
const f1 = fitPortal(s1, new THREE.Vector3(1.99, -1.49, 0), up, none, [s1])!;
near(f1.u, 2 - PORTAL.hw); near(f1.v, -1.5 + PORTAL.hh); near(f1.roll, 0);
// 7) Fläche kleiner als das Portal → kein Platz.
assert.equal(fitPortal(wall(1, 1), new THREE.Vector3(), up, none, [wall(1, 1)]), null);
// 8) Anderes Portal am selben Ort → wird beiseitegeschoben, keine Überlappung.
const other = { surface: s1, u: 0, v: 0, roll: 0 } as any;
const f2 = fitPortal(s1, new THREE.Vector3(0.1, 0, 0), up, other, [s1])!;
assert.ok(Math.abs(f2.u) >= 2 * PORTAL.hw - 1e-6 || f2 === null, `zu nah: ${f2.u}`);
// 9) Dunkles Feld derselben Ebene unter dem Portal → abgelehnt.
const dark = wall(1, 1, false, 0.01);
assert.equal(fitPortal(s1, new THREE.Vector3(0, 0, 0), up, none, [s1, dark]), null);

// 10) 2D: Bodenportal (Normale +y) → Wandportal links (Normale +x). Fall nach unten kommt waagerecht nach rechts heraus.
const A2 = frame2d(4, 0, 0, 1), B2 = frame2d(-14, 5, 1, 0), M2 = portalTransform(A2, B2);
nearV(new THREE.Vector3(0, -6, 0).applyQuaternion(portalRotation(M2)), new THREE.Vector3(6, 0, 0));
nearV(new THREE.Vector3(4, 0.5, 0).applyMatrix4(M2), new THREE.Vector3(-14.5, 5, 0)); // 0,5 vor A → 0,5 hinter B
const p2 = new THREE.Vector3(4.3, -0.2, 0).applyMatrix4(M2);
near(p2.z, 0); // bleibt in der Bildebene
near(angle2d(M2), Math.PI / 2); // reine Drehung um +90° (unten → rechts), keine Spiegelung
assert.ok(new THREE.Matrix4().extractRotation(M2).determinant() > 0);
console.log('portalMath (3D + 2D) + Platzprüfung: alle Prüfungen bestanden');
