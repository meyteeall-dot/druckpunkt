import * as THREE from 'three';

/*
 * Portal-Mathematik, geteilt von Rendering, Teleport (Meilenstein 4) und 2D-Modus (Meilenstein 7).
 * Konvention: lokale +Z-Achse eines Portals = Flächennormale (zeigt aus der Wand heraus).
 */

const FLIP = new THREE.Matrix4().makeRotationY(Math.PI);

/**
 * out = B · Ry(π) · A⁻¹
 * Bildet alles, was vor Portal A liegt, so ab, als läge es hinter Portal B (Eintritt A → Austritt B).
 * Die Drehung um 180° macht aus "hinein in A" (−Z) ein "heraus aus B" (+Z).
 * Positionen: applyMatrix4; Richtungen/Geschwindigkeiten: nur der Rotationsanteil (transformDirection
 * normiert – für Geschwindigkeiten daher die Rotation aus `portalRotation` verwenden).
 */
export function portalTransform(a: THREE.Matrix4, b: THREE.Matrix4, out = new THREE.Matrix4()) {
  return out.copy(a).invert().premultiply(FLIP).premultiply(b);
}

/** Reine Rotation der Portal-Transformation (für Geschwindigkeiten und Orientierungen). */
export function portalRotation(m: THREE.Matrix4, out = new THREE.Quaternion()) {
  return out.setFromRotationMatrix(new THREE.Matrix4().extractRotation(m));
}

/**
 * Oblique-Near-Plane-Clipping nach Lengyel: ersetzt die Near-Plane der Projektion durch eine
 * beliebige Ebene im Kameraraum (positive Seite = sichtbar). So wird alles hinter dem
 * Austrittsportal weggeschnitten, ohne extra Clip-Planes in jedem Shader.
 * Allgemeine Form – funktioniert für perspektivische und orthografische Projektionen.
 */
export function obliqueProjection(proj: THREE.Matrix4, plane: THREE.Vector4) {
  const e = proj.elements;
  const q = new THREE.Vector4(Math.sign(plane.x), Math.sign(plane.y), 1, 1)
    .applyMatrix4(proj.clone().invert());
  const c = plane.clone().multiplyScalar(2 / plane.dot(q));
  // Dritte Zeile (Spaltenmajor: 2, 6, 10, 14) = c − vierte Zeile.
  e[2] = c.x - e[3];
  e[6] = c.y - e[7];
  e[10] = c.z - e[11];
  e[14] = c.w - e[15];
  return proj;
}
