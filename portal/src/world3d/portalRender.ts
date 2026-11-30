import * as THREE from 'three';
import { obliqueProjection, portalTransform } from '../core/portalMath';
import { PORTAL, type Portal } from './portal';

/**
 * Durchblick-Rendering per Render-to-Texture.
 *
 * Blick in Portal P (Ausgang Q): virtuelle Kamera = M · Kamera mit M = Q · Ry(π) · P⁻¹.
 * Alles zwischen virtueller Kamera und Q wird per Oblique-Near-Plane abgeschnitten.
 * In dieser Ansicht ist Q immer von hinten zu sehen (einseitig → unsichtbar), höchstens P erscheint
 * wieder – Rekursion ist daher eine lineare Kette: Ebene k nutzt Kamera Mᵏ · Kamera.
 * Gerendert wird von der tiefsten Ebene nach oben; jede Ebene tastet die nächsttiefere im
 * Bildschirmraum ab (gleiche Projektion → gleiche Pixel). Die tiefste Ebene zeigt die Membran.
 */
export class PortalRenderer {
  depth = 3;
  scale = 1; // Auflösungsfaktor der Portaltexturen (Qualitätsstufe)
  /** Zähler für das Debug-Overlay: Portal-Renderings und tiefste Ebene im letzten Bild. */
  readonly stats = { renders: 0, deepest: 0 };

  private rt: Record<'blue' | 'orange' | 'tmp', THREE.WebGLRenderTarget>;
  private vPersp = new THREE.PerspectiveCamera();
  private vOrtho = new THREE.OrthographicCamera();
  private frustum = new THREE.Frustum();
  private sphere = new THREE.Sphere(new THREE.Vector3(), PORTAL.hh * 1.1);
  private screen = new THREE.Vector2(1, 1);

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene,
              private portals: [Portal, Portal], private snapFade: (camPos: THREE.Vector3) => void) {
    const mk = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); // HDR wie der Bildschirm vor dem Tonemapping
    this.rt = { blue: mk(), orange: mk(), tmp: mk() };
    for (const c of [this.vPersp, this.vOrtho]) { c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; }
  }

  resize() {
    this.renderer.getDrawingBufferSize(this.screen);
    const w = Math.max(1, Math.floor(this.screen.x * this.scale)), h = Math.max(1, Math.floor(this.screen.y * this.scale));
    Object.values(this.rt).forEach((t) => t.setSize(w, h));
  }

  /** Vor dem Hauptbild aufrufen. Danach zeigen beide Portalflächen ihre fertige Durchsicht. */
  render(cam: THREE.Camera) {
    const [a, b] = this.portals;
    const live = a.placed && b.placed;
    this.stats.renders = this.stats.deepest = 0;
    for (const p of this.portals) {
      const u = p.disc.material.uniforms;
      u.live.value = live ? 1 : 0;
      u.map.value = this.rt[p.color].texture;
      u.res.value.copy(this.screen);
    }
    if (!live) return;
    this.chain(a, b, cam);
    this.chain(b, a, cam);
    this.renderer.setRenderTarget(null);
    for (const p of this.portals) {
      const u = p.disc.material.uniforms;
      u.live.value = 1;
      u.map.value = this.rt[p.color].texture;
      u.res.value.copy(this.screen);
    }
  }

  /** Ist Portal p aus einer Kamera (Weltmatrix + Projektion) sichtbar und von vorn zu sehen? */
  private sees(p: Portal, world: THREE.Matrix4, proj: THREE.Matrix4) {
    const pos = new THREE.Vector3().setFromMatrixPosition(world);
    if (pos.sub(p.center).dot(p.normal) <= 0) return false;
    this.frustum.setFromProjectionMatrix(proj.clone().multiply(world.clone().invert()));
    this.sphere.center.copy(p.center);
    return this.frustum.intersectsSphere(this.sphere);
  }

  private chain(p: Portal, q: Portal, cam: THREE.Camera) {
    if (!this.sees(p, cam.matrixWorld, cam.projectionMatrix)) return; // Frustum-Check: unsichtbar → nichts rendern
    const M = portalTransform(p.group.matrixWorld, q.group.matrixWorld);

    // Kameras der Ebenen 1..D; abbrechen, sobald P in einer Ebene nicht mehr zu sehen ist.
    const cams: THREE.Matrix4[] = [];
    let m = cam.matrixWorld.clone();
    for (let k = 1; k <= this.depth; k++) {
      m = M.clone().multiply(m);
      cams.push(m);
      if (!this.sees(p, m, cam.projectionMatrix)) break;
    }

    this.stats.deepest = Math.max(this.stats.deepest, cams.length);
    this.stats.renders += cams.length;
    const v = (cam as THREE.OrthographicCamera).isOrthographicCamera ? this.vOrtho : this.vPersp;
    const u = p.disc.material.uniforms;
    const plane = new THREE.Plane();
    for (let k = cams.length; k >= 1; k--) {
      const target = k % 2 ? this.rt[p.color] : this.rt.tmp; // Ebene 1 landet im Portal-Target
      const source = k % 2 ? this.rt.tmp : this.rt[p.color];

      v.matrixWorld.copy(cams[k - 1]);
      v.matrixWorldInverse.copy(cams[k - 1]).invert();
      // Nur was vor dem Austrittsportal Q liegt, ist durch P zu sehen.
      plane.setFromNormalAndCoplanarPoint(q.normal, q.center).applyMatrix4(v.matrixWorldInverse);
      v.projectionMatrix.copy(cam.projectionMatrix);
      obliqueProjection(v.projectionMatrix, new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant));
      v.projectionMatrixInverse.copy(v.projectionMatrix).invert();

      u.map.value = source.texture;
      u.live.value = k === cams.length ? 0 : 1; // tiefste Ebene: Membran
      u.res.value.set(target.width, target.height);

      this.snapFade(new THREE.Vector3().setFromMatrixPosition(cams[k - 1]));
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.scene, v);
    }
    // Sofort auf das fertige Ergebnis zeigen – sonst tastet P in der nächsten Kette "tmp" ab,
    // während dort hineingerendert wird (Feedback-Schleife).
    u.map.value = this.rt[p.color].texture;
    u.live.value = 1;
  }
}
