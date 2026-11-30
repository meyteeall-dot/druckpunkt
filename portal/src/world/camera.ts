import * as THREE from 'three';
import type { View } from '../core/state';
import { ROOM2 } from './level';

const FOV = 32;
// 2,5D: Kamera auf Höhe der Bildmitte – die Perspektive zeigt Boden von oben und Decke von unten
// (Portale auf beiden bleiben sichtbar); leichter Seitenblick, damit die Raumtiefe lesbar wird.
const TILT = 0;
const YAW = 8 * (Math.PI / 180);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/**
 * Kamera für beide Ansichten: 2D = orthografisch frontal, 2,5D = perspektivisch, leicht geneigt.
 * Pan/Zoom teilen sich denselben Ausschnitt (Mitte x/y, sichtbare Höhe h in der Ebene z = 0).
 * Beim Umschalten blendet `blend` weich über: Neigung und Abstand wachsen aus der Frontalansicht heraus.
 */
export class ViewCamera {
  readonly ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -50, 50);
  readonly persp = new THREE.PerspectiveCamera(FOV, 1, 0.5, 400);
  view: View = '2d';
  private blend = 0;                  // 0 = 2D, 1 = 2,5D
  private v = { x: 0, y: ROOM2.h / 2, h: ROOM2.h + 2 };
  private W = 1; private H = 1;
  private plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private ray = new THREE.Raycaster();

  get camera(): THREE.Camera { return this.blend > 0.001 ? this.persp : this.ortho; }
  /** Weltmeter pro Bildschirmpixel (für Tipp-Toleranzen). */
  get perPixel() { return this.v.h / this.H; }

  resize(w: number, h: number) {
    const first = this.W === 1;
    this.W = w; this.H = h;
    this.persp.aspect = w / h;
    if (first) this.fit();
  }

  /** Ganzen Raum zeigen. */
  fit() {
    this.v = { x: 0, y: ROOM2.h / 2, h: Math.max(ROOM2.h + 2, (ROOM2.w + 2) / (this.W / this.H)) };
  }

  pan(dx: number, dy: number) {
    this.v.x -= dx * this.perPixel;
    this.v.y += dy * this.perPixel;
  }

  /** Zoom zum Zeiger hin: der Weltpunkt unter dem Zeiger bleibt stehen. */
  zoomAt(f: number, px: number, py: number) {
    const a = this.toWorld(px, py);
    this.v.h = clamp(this.v.h * f, 4, 70);
    this.update(0);
    const b = this.toWorld(px, py);
    if (a && b) { this.v.x += a.x - b.x; this.v.y += a.y - b.y; }
  }

  /** Bildschirmpunkt → Punkt in der Simulationsebene z = 0. */
  toWorld(px: number, py: number) {
    this.ray.setFromCamera(new THREE.Vector2((px / this.W) * 2 - 1, -(py / this.H) * 2 + 1), this.camera);
    const p = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
    return p ? new THREE.Vector2(p.x, p.y) : null;
  }

  /** Raycaster für Objekt-Treffer. */
  raycaster(px: number, py: number) {
    this.ray.setFromCamera(new THREE.Vector2((px / this.W) * 2 - 1, -(py / this.H) * 2 + 1), this.camera);
    return this.ray;
  }

  update(dt: number) {
    const v = this.v;
    v.h = clamp(v.h, 4, 70);
    v.x = clamp(v.x, -ROOM2.w / 2, ROOM2.w / 2);
    v.y = clamp(v.y, 0, ROOM2.h);
    this.blend += ((this.view === '2.5d' ? 1 : 0) - this.blend) * (1 - Math.exp(-dt * 6));
    if (Math.abs(this.blend - (this.view === '2.5d' ? 1 : 0)) < 1e-3) this.blend = this.view === '2.5d' ? 1 : 0;

    const a = this.W / this.H, o = this.ortho;
    Object.assign(o, { left: (-v.h * a) / 2, right: (v.h * a) / 2, top: v.h / 2, bottom: -v.h / 2 }); // relativ zur Kameraposition
    o.position.set(v.x, v.y, 20);
    o.lookAt(v.x, v.y, 0);
    o.updateProjectionMatrix();
    o.updateMatrixWorld();

    // Abstand so, dass in z = 0 etwa die Höhe h sichtbar ist; Neigung/Seitenblick wachsen mit blend.
    const dist = v.h / 2 / Math.tan((FOV * Math.PI) / 360);
    const t = TILT * this.blend, y = YAW * this.blend;
    this.persp.position.set(v.x + dist * Math.sin(y) * Math.cos(t), v.y + dist * Math.sin(t), dist * Math.cos(t) * Math.cos(y));
    this.persp.lookAt(v.x, v.y, 0);
    this.persp.updateProjectionMatrix();
    this.persp.updateMatrixWorld();
  }
}
