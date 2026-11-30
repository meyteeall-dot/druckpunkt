import * as THREE from 'three';

/**
 * Eine ebene, rechteckige Fläche des Raums. Lokale +Z-Achse des Meshes = Flächennormale.
 * Dieses Datenmodell nutzen später auch Physik (Collider) und Portal-Platzierung.
 */
export interface Surface {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  w: number;
  h: number;
  portalable: boolean;
  /** Ziel-Opazität, wenn die Kamera hinter der Fläche steht; null = nie ausblenden. */
  fade: number | null;
  /** Index in `hulls`, falls die Fläche zu einem Keil gehört (dessen Collider muss mit abgeschaltet werden). */
  solid?: number;
  /** Normale und Mittelpunkt in Weltkoordinaten (Raum ist statisch). */
  n: THREE.Vector3;
  c: THREE.Vector3;
}

export const ROOM = { w: 24, d: 24, h: 7 } as const;
const PANEL = 2; // Kantenlänge eines Paneels in Metern

/** Paneel-Textur: Grundfarbe, leicht abgedunkelte Ränder (Fasen-/AO-Eindruck) und feine Fuge. */
function panelTexture(base: string, edge: string, joint: string) {
  const size = 512, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, size * 0.2, size / 2, size / 2, size * 0.75);
  grad.addColorStop(0, base);
  grad.addColorStop(1, edge);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  g.strokeStyle = joint;
  g.lineWidth = 4; // je 2 px pro Seite, beim Kacheln ergibt das eine 4-px-Fuge
  g.strokeRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const TEX = {
  light: panelTexture('#f8f9fb', '#eceef2', '#cfd5de'),
  dark: panelTexture('#353b48', '#2a2f3a', '#1b1f27'),
};

function surfaceMaterial(portalable: boolean, w: number, h: number) {
  const map = (portalable ? TEX.light : TEX.dark).clone();
  map.repeat.set(w / PANEL, h / PANEL);
  return new THREE.MeshStandardMaterial({
    map,
    roughness: portalable ? 0.92 : 0.7,
    metalness: portalable ? 0 : 0.15,
  });
}

export function buildRoom(scene: THREE.Scene) {
  const surfaces: Surface[] = [];
  const darkSide = new THREE.MeshStandardMaterial({ color: 0x2f3440, roughness: 0.75, side: THREE.DoubleSide });

  /** Fläche in `parent` anlegen; center/normal/up in dessen lokalen Koordinaten. */
  function surface(parent: THREE.Object3D, center: THREE.Vector3, normal: THREE.Vector3, up: THREE.Vector3,
                   w: number, h: number, portalable = true, fade: number | null = null) {
    const n = normal.clone().normalize(), u = up.clone().normalize();
    const right = new THREE.Vector3().crossVectors(u, n);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), surfaceMaterial(portalable, w, h));
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, u, n));
    mesh.position.copy(center);
    mesh.receiveShadow = true;
    mesh.castShadow = fade === null; // Hülle wirft keinen Schatten, sonst verdunkelt sie den Raum
    parent.add(mesh);
    surfaces.push({ mesh, w, h, portalable, fade, n: new THREE.Vector3(), c: new THREE.Vector3() });
    return mesh;
  }

  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const { w: W, d: D, h: H } = ROOM;

  // ---- Hülle: Boden, Decke, vier Wände (Normalen zeigen nach innen) ----
  surface(scene, V(0, 0, 0), V(0, 1, 0), V(0, 0, -1), W, D);
  surface(scene, V(0, H, 0), V(0, -1, 0), V(0, 0, 1), W, D, true, 0);
  surface(scene, V(0, H / 2, -D / 2), V(0, 0, 1), V(0, 1, 0), W, H, true, 0.08);
  surface(scene, V(0, H / 2, D / 2), V(0, 0, -1), V(0, 1, 0), W, H, true, 0.08);
  surface(scene, V(-W / 2, H / 2, 0), V(1, 0, 0), V(0, 1, 0), D, H, true, 0.08);
  surface(scene, V(W / 2, H / 2, 0), V(-1, 0, 0), V(0, 1, 0), D, H, true, 0.08);

  // ---- Dunkle, nicht portalfähige Felder (minimal vor der Fläche, gegen Z-Fighting) ----
  const e = 0.01;
  surface(scene, V(-7, e, 7), V(0, 1, 0), V(0, 0, -1), 4, 6, false);
  surface(scene, V(2, e, 2), V(0, 1, 0), V(0, 0, -1), 2, 2, false);
  surface(scene, V(-2, H / 2, -D / 2 + e), V(0, 0, 1), V(0, 1, 0), 4, H, false, 0.08);
  surface(scene, V(W / 2 - e, H / 2, 6), V(-1, 0, 0), V(0, 1, 0), 6, H, false, 0.08);

  // ---- Erhöhte Plattform (Quader ohne Unterseite) ----
  const plat = new THREE.Group();
  plat.position.set(6, 0, -6);
  scene.add(plat);
  const pw = 6, ph = 1.5;
  surface(plat, V(0, ph, 0), V(0, 1, 0), V(0, 0, -1), pw, pw);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, n = V(Math.sin(a), 0, Math.cos(a));
    surface(plat, n.clone().multiplyScalar(pw / 2).setY(ph / 2), n, V(0, 1, 0), pw, ph);
  }

  /**
   * Keil: Schräge steigt Richtung lokal -Z an. Schräge (und optional Rückwand) portalfähig,
   * Dreiecksseiten dunkel. Die sechs Eckpunkte landen in `hulls` (konvexer Collider).
   */
  const hulls: THREE.Vector3[][] = [];
  function wedge(x: number, z: number, rotY: number, w: number, len: number, h: number, back: boolean) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
    const first = surfaces.length;
    surface(g, V(0, h / 2, 0), V(0, len, h), V(0, h, -len), w, Math.hypot(len, h));
    if (back) surface(g, V(0, h / 2, -len / 2), V(0, 0, -1), V(0, 1, 0), w, h);
    surfaces.slice(first).forEach((s) => (s.solid = hulls.length));
    for (const sx of [-w / 2, w / 2]) {
      const geo = new THREE.BufferGeometry().setFromPoints([V(sx, 0, len / 2), V(sx, 0, -len / 2), V(sx, h, -len / 2)]);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, darkSide);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    g.updateMatrixWorld(true);
    hulls.push([-w / 2, w / 2].flatMap((sx) =>
      [V(sx, 0, len / 2), V(sx, 0, -len / 2), V(sx, h, -len / 2)].map((p) => p.applyMatrix4(g.matrixWorld))));
  }
  wedge(6, 0, 0, 4, 6, ph, false);              // Rampe zur Plattform (~14°)
  wedge(-6, -6, Math.PI / 2, 4, 3.5, 3.5, true); // 45°-Schräge für Fling-Experimente

  // Weltdaten für die statischen Flächen einmalig berechnen.
  scene.updateMatrixWorld(true);
  for (const s of surfaces) {
    s.mesh.getWorldPosition(s.c);
    s.n.set(0, 0, 1).applyQuaternion(s.mesh.getWorldQuaternion(new THREE.Quaternion()));
  }

  const toCam = new THREE.Vector3();
  const target = (s: Surface, camPos: THREE.Vector3) =>
    toCam.subVectors(camPos, s.c).dot(s.n) < 0 ? s.fade! : 1; // Kamera hinter der Fläche → ausblenden
  const apply = (s: Surface, o: number) => {
    const m = s.mesh.material;
    m.opacity = o;
    m.transparent = o < 0.99;
    m.depthWrite = o > 0.5;
    s.mesh.visible = o > 0.01;
  };
  const alpha = new Map<Surface, number>(); // geglättete Opazität für die Hauptkamera

  /** Wände/Decke, hinter denen die Hauptkamera steht, weich ausblenden. */
  function update(camPos: THREE.Vector3, dt: number) {
    const k = 1 - Math.exp(-dt * 10);
    for (const s of surfaces) {
      if (s.fade === null) continue;
      const a = alpha.get(s) ?? 1;
      const next = a + (target(s, camPos) - a) * k;
      alpha.set(s, next);
      apply(s, next);
    }
  }

  /** Sofortige Ausblendung für eine andere Kamera (virtuelle Portalkamera); `update` stellt danach wieder her. */
  function snap(camPos: THREE.Vector3) {
    for (const s of surfaces) if (s.fade !== null) apply(s, target(s, camPos));
  }

  return { surfaces, hulls, update, snap };
}
