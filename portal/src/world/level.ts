import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier2d-compat';

/** Seitenansicht: Raum 28 × 14 m, x ∈ [−14, 14], y ∈ [0, 14]. */
export const ROOM2 = { w: 28, h: 14 } as const;
const WALL = 0.6;   // gezeichnete Wandstärke
/** Raumtiefe der 2,5D-Darstellung (m). Die Physik bleibt 2D. */
export const DEPTH = 3;
/** Halbe Portallänge entlang der Wand (m). */
export const HL = 1;
const T = 0.3;      // Kollisionsdicke hinter der Linie

/** Ein Wandabschnitt. Normale = links von a→b (zeigt in den freien Raum). */
export interface Seg {
  a: THREE.Vector2; b: THREE.Vector2;
  t: THREE.Vector2; n: THREE.Vector2; len: number;
  portalable: boolean;
  /** Fläche eines vollen Körpers (wird als Füllung gezeichnet, nicht als Wandstreifen). */
  solid?: boolean;
}

function seg(ax: number, ay: number, bx: number, by: number, portalable = true, solid = false): Seg {
  const a = new THREE.Vector2(ax, ay), b = new THREE.Vector2(bx, by);
  const d = b.clone().sub(a), len = d.length(), t = d.divideScalar(len);
  return { a, b, t, n: new THREE.Vector2(-t.y, t.x), len, portalable, solid };
}

/**
 * Raum gegen den Uhrzeigersinn (Normalen innen), Körper im Uhrzeigersinn (Normalen außen).
 * Dunkle Abschnitte sind eigene, nicht portalfähige Segmente.
 */
export const SEGS: Seg[] = [
  // Boden (unter Schräge und Plattform ausgespart)
  seg(-14, 0, -9, 0), seg(-5, 0, -2, 0), seg(-2, 0, 2, 0, false), seg(2, 0, 7, 0),
  // rechte Wand über der Plattform, Decke, linke Wand (oben dunkel)
  seg(14, 4, 14, 14), seg(14, 14, -14, 14), seg(-14, 14, -14, 9, false), seg(-14, 9, -14, 0),
  // Plattform rechts: Oberseite + linke Flanke
  seg(7, 4, 14, 4, true, true), seg(7, 0, 7, 4, true, true),
  // 45°-Schräge links: Hypotenuse + rechte Flanke
  seg(-9, 0, -5, 4, true, true), seg(-5, 4, -5, 0, true, true),
];

/** Volle Körper (nur Optik), damit Plattform und Schräge nicht hohl aussehen. */
const SOLIDS: [number, number][][] = [
  [[7, 0], [14, 0], [14, 4], [7, 4]],
  [[-9, 0], [-5, 0], [-5, 4]],
];

/** Paneel-Textur der Rückwand (2-m-Raster, feine Fugen). */
function panelTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 40, 128, 128, 190);
  grad.addColorStop(0, '#f8f9fb'); grad.addColorStop(1, '#eef0f3');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#dfe3e9'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(ROOM2.w / 2, ROOM2.h / 2);
  t.anisotropy = 8;
  return t;
}

/**
 * Statische Geometrie als beleuchtete 3D-Körper mit Raumtiefe DEPTH (z ∈ [−D/2, D/2]).
 * Flaches 2D blickt frontal darauf, 2,5D schräg – es ist dieselbe Szene.
 */
export function drawLevel(scene: THREE.Scene) {
  const back = new THREE.Mesh(new THREE.PlaneGeometry(ROOM2.w, ROOM2.h),
    new THREE.MeshStandardMaterial({ map: panelTexture(), roughness: 0.95 }));
  back.position.set(0, ROOM2.h / 2, -DEPTH / 2);
  back.receiveShadow = true;
  scene.add(back);

  const mat = {
    light: new THREE.MeshStandardMaterial({ color: 0xd6dbe3, roughness: 0.9 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b303b, roughness: 0.7, metalness: 0.15 }),
  };
  // Raumhülle wirft keinen Schatten (sonst liegt ein grauer Balken unter der Decke); Körper schon.
  const add = (m: THREE.Mesh, cast = false) => { m.castShadow = cast; m.receiveShadow = true; scene.add(m); };

  for (const pts of SOLIDS) {
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))),
      { depth: DEPTH, bevelEnabled: false }).translate(0, 0, -DEPTH / 2);
    add(new THREE.Mesh(geo, mat.light), true);
  }
  for (const s of SEGS) {
    if (s.solid) continue; // Körperflächen sind schon als Füllung da
    const mid = s.a.clone().add(s.b).multiplyScalar(0.5);
    // Dunkle Abschnitte minimal dicker, damit sie die angrenzende helle Wand sauber überdecken.
    const w = new THREE.Mesh(new THREE.BoxGeometry(s.len, s.portalable ? WALL : WALL + 0.02, DEPTH + (s.portalable ? 0 : 0.02)),
      s.portalable ? mat.light : mat.dark);
    w.position.set(mid.x - s.n.x * WALL / 2, mid.y - s.n.y * WALL / 2, 0);
    w.rotation.z = Math.atan2(s.t.y, s.t.x);
    add(w);
  }
  // Ecken und Lücken der Außenhülle (unter Schräge/Plattform, rechts neben der Plattform) schließen.
  const W = WALL;
  for (const [x0, x1, y0, y1] of [[-14 - W, -14, -W, 0], [14, 14 + W, 14, 14 + W], [-14 - W, -14, 14, 14 + W],
    [-9, -5, -W, 0], [7, 14 + W, -W, 0], [14, 14 + W, 0, 4]]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, DEPTH), mat.light);
    c.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0);
    add(c);
  }
}

/**
 * Passt ein Portal (halbe Länge HL) auf das Segment? Am Rand nach innen schieben, dem anderen
 * Portal ausweichen. Liefert die Position entlang des Segments oder null.
 */
export function fit(seg: Seg, s: number, other: { seg: Seg | null; s: number }): number | null {
  if (!seg.portalable || seg.len < 2 * HL) return null;
  let v = Math.min(seg.len - HL, Math.max(HL, s));
  if (other.seg === seg && Math.abs(v - other.s) < 2 * HL) {
    v = v >= other.s ? other.s + 2 * HL : other.s - 2 * HL;
    if (v < HL || v > seg.len - HL) return null;
  }
  return v;
}

/** Collider je Segment (dünne Box hinter der Linie). Liefert Collider-Handle → Segment. */
export function buildColliders(R: typeof RAPIER, world: RAPIER.World) {
  const segOf = new Map<number, Seg>();
  for (const s of SEGS) {
    const mid = s.a.clone().add(s.b).multiplyScalar(0.5).addScaledVector(s.n, -T / 2);
    const c = world.createCollider(R.ColliderDesc.cuboid(s.len / 2, T / 2)
      .setTranslation(mid.x, mid.y).setRotation(Math.atan2(s.t.y, s.t.x)).setFriction(0.7));
    segOf.set(c.handle, s);
  }
  return segOf;
}
