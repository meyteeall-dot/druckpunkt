import * as THREE from 'three';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const DEG = Math.PI / 180;

/** Kamerazustand in Kugelkoordinaten um einen Zielpunkt am Boden. */
interface Rig { yaw: number; pitch: number; dist: number; target: THREE.Vector3 }

/**
 * Schräge Vogelperspektive: Orbit, Pan, Zoom mit gedämpfter Bewegung.
 * Eingaben verändern nur `goal`; `update()` zieht den sichtbaren Zustand weich hinterher.
 * Perspektivisch oder isometrisch-orthografisch umschaltbar.
 */
export class BirdCamera {
  static readonly PITCH_MIN = 25 * DEG; // nie flacher: kein Blick unter den Boden
  static readonly PITCH_MAX = 85 * DEG;
  static readonly DIST_MIN = 6;
  static readonly DIST_MAX = 70;
  static readonly FOV = 40;

  readonly persp = new THREE.PerspectiveCamera(BirdCamera.FOV, 1, 0.1, 400);
  readonly ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  iso = false;

  private goal: Rig = { yaw: 35 * DEG, pitch: 52 * DEG, dist: 34, target: new THREE.Vector3() };
  private cur: Rig = { ...this.goal, target: this.goal.target.clone() };
  private aspect = 1;
  private viewH = 1;

  /** Bereich, in dem der Zielpunkt bleiben muss (halbe Raumgröße). */
  constructor(private bounds: { x: number; z: number }) {}

  get camera(): THREE.Camera { return this.iso ? this.ortho : this.persp; }
  get yaw() { return this.cur.yaw; }

  /** Liefert die Position des verfolgten Objekts, null = Objekt weg. */
  private followFn: (() => THREE.Vector3 | null) | null = null;
  follow(fn: (() => THREE.Vector3 | null) | null) { this.followFn = fn; }

  private fitted = false;

  resize(w: number, h: number) {
    this.aspect = w / h;
    if (!this.fitted) {
      // Startabstand ans Format anpassen: im Hochformat weiter weg, damit der Raum ganz drauf ist.
      this.fitted = true;
      this.goal.dist = this.cur.dist = clamp(34 / Math.min(1, this.aspect * 1.2), BirdCamera.DIST_MIN, BirdCamera.DIST_MAX);
    }
    this.viewH = h;
    this.persp.aspect = this.aspect;
    this.persp.updateProjectionMatrix();
  }

  /** Drehen um die Szene; Pixel-Deltas. */
  orbit(dx: number, dy: number) {
    this.goal.yaw -= dx * 0.006;
    this.goal.pitch = clamp(this.goal.pitch + dy * 0.005, BirdCamera.PITCH_MIN, BirdCamera.PITCH_MAX);
  }

  /** Drehung um die Hochachse in Radiant (Zwei-Finger-Drehgeste). */
  rotate(rad: number) { this.goal.yaw -= rad; }

  /** Verschieben am Boden; Pixel-Deltas, der Boden "klebt" ungefähr am Finger. */
  pan(dx: number, dy: number) {
    this.followFn = null; // Verschieben beendet das Folgen
    const g = this.goal;
    const s = (2 * g.dist * Math.tan((BirdCamera.FOV * DEG) / 2)) / this.viewH;
    const sy = s / Math.sin(g.pitch); // Bodenverkürzung bei schräger Sicht ausgleichen
    const c = Math.cos(g.yaw), n = Math.sin(g.yaw);
    // rechts = (cos, 0, -sin), vorwärts am Boden = (-sin, 0, -cos)
    g.target.x = clamp(g.target.x - c * dx * s - n * dy * sy, -this.bounds.x, this.bounds.x);
    g.target.z = clamp(g.target.z + n * dx * s - c * dy * sy, -this.bounds.z, this.bounds.z);
  }

  /** factor < 1 = näher heran. */
  zoom(factor: number) {
    this.goal.dist = clamp(this.goal.dist * factor, BirdCamera.DIST_MIN, BirdCamera.DIST_MAX);
  }

  update(dt: number) {
    const k = 1 - Math.exp(-dt * 12); // bildratenunabhängige Dämpfung
    const g = this.goal, c = this.cur;
    if (this.followFn) {
      const p = this.followFn();
      if (p) g.target.copy(p); else this.followFn = null;
    }
    c.yaw += (g.yaw - c.yaw) * k;
    c.pitch += (g.pitch - c.pitch) * k;
    c.dist += (g.dist - c.dist) * k;
    c.target.lerp(g.target, k);

    const dir = new THREE.Vector3(
      Math.cos(c.pitch) * Math.sin(c.yaw), Math.sin(c.pitch), Math.cos(c.pitch) * Math.cos(c.yaw));

    this.persp.position.copy(c.target).addScaledVector(dir, c.dist);
    this.persp.lookAt(c.target);

    // Ortho: gleiche Blickrichtung, feste große Distanz (kein Near-Clipping), Ausschnitt folgt dem Zoom.
    const halfH = c.dist * Math.tan((BirdCamera.FOV * DEG) / 2);
    const o = this.ortho;
    o.top = halfH; o.bottom = -halfH;
    o.left = -halfH * this.aspect; o.right = halfH * this.aspect;
    o.position.copy(c.target).addScaledVector(dir, 120);
    o.lookAt(c.target);
    o.updateProjectionMatrix();
  }
}
