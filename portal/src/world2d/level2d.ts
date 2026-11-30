import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier2d-compat';

/** Seitenansicht: Raum 28 × 14 m, x ∈ [−14, 14], y ∈ [0, 14]. */
export const ROOM2 = { w: 28, h: 14 } as const;
const WALL = 0.6;   // gezeichnete Wandstärke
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

/** Hintergrund-Paneele wie im 3D-Raum (2-m-Raster). */
function backTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f7f8fa'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#e2e6ec'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(ROOM2.w / 2, ROOM2.h / 2);
  return t;
}

/** Statische Geometrie zeichnen (z = 0,5: über den Objekten, damit Eingetauchtes verdeckt ist). */
export function drawLevel(scene: THREE.Scene) {
  const back = new THREE.Mesh(new THREE.PlaneGeometry(ROOM2.w, ROOM2.h), new THREE.MeshBasicMaterial({ map: backTexture() }));
  back.position.set(0, ROOM2.h / 2, -1);
  scene.add(back);

  const fill = new THREE.MeshBasicMaterial({ color: 0xd8dde5 });
  for (const pts of SOLIDS) {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))), fill);
    m.position.z = 0.45;
    scene.add(m);
  }
  const mat = {
    light: new THREE.MeshBasicMaterial({ color: 0xd8dde5 }),
    dark: new THREE.MeshBasicMaterial({ color: 0x2b303b }),
    face: new THREE.MeshBasicMaterial({ color: 0xb9c0cb }),
  };
  for (const s of SEGS) {
    const ang = Math.atan2(s.t.y, s.t.x), mid = s.a.clone().add(s.b).multiplyScalar(0.5);
    if (!s.solid) { // Körperflächen sind schon als Füllung da
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(s.len + WALL * 0.02, WALL), s.portalable ? mat.light : mat.dark);
      wall.position.set(mid.x - s.n.x * WALL / 2, mid.y - s.n.y * WALL / 2, 0.5);
      wall.rotation.z = ang;
      scene.add(wall);
    }
    if (s.portalable) { // feine Kante = sichtbare Oberfläche
      const face = new THREE.Mesh(new THREE.PlaneGeometry(s.len, 0.05), mat.face);
      face.position.set(mid.x - s.n.x * 0.025, mid.y - s.n.y * 0.025, 0.55);
      face.rotation.z = ang;
      scene.add(face);
    }
  }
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
