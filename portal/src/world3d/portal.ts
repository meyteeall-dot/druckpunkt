import * as THREE from 'three';
import type { Surface } from './room';

/** Halbachsen der Portal-Ellipse (m). */
export const PORTAL = { hw: 0.65, hh: 1.05 } as const;
export type PortalColor = 'blue' | 'orange';
const COLORS: Record<PortalColor, number> = { blue: 0x2f7bff, orange: 0xff8a3d };
const LIFT = 0.004; // Abstand vor der Fläche gegen Z-Fighting

const vert = /* glsl */`
  varying vec2 vP;
  void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Portalfläche: zeigt die Durchsicht (Bildschirmraum-Abtastung) oder eine Membran, solange kein Partner da ist. */
const discFrag = /* glsl */`
  uniform sampler2D map; uniform vec2 res; uniform float live; uniform vec3 color; uniform float time;
  varying vec2 vP;
  void main() {
    float r = length(vP);
    vec3 view = texture2D(map, gl_FragCoord.xy / res).rgb;
    float swirl = 0.5 + 0.5 * sin(r * 14.0 - time * 3.0 + atan(vP.y, vP.x) * 2.0);
    vec3 membrane = mix(color, vec3(1.0), 0.5 + 0.2 * swirl);
    vec3 col = mix(membrane, view, live);
    col = mix(col, color, smoothstep(0.86, 1.0, r) * 0.4); // farbiger Innenrand
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Leuchtender, flackernder Rand. */
const rimFrag = /* glsl */`
  uniform vec3 color; uniform float time;
  varying vec2 vP;
  void main() {
    float r = length(vP), a = atan(vP.y, vP.x);
    float band = 1.0 - clamp(abs(r - 1.0) / 0.13, 0.0, 1.0);
    float flick = 0.5 + 0.5 * sin(a * 7.0 + time * 5.0) * sin(a * 3.0 - time * 2.1 + r * 9.0);
    float alpha = pow(band, 1.4) * (0.55 + 0.45 * flick);
    vec3 col = mix(color, vec3(1.0), pow(band, 6.0) * 0.7);
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }`;

const DISC_GEO = new THREE.CircleGeometry(1, 72);
const RIM_GEO = new THREE.RingGeometry(0.87, 1.13, 96);
const easeOutBack = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

export class Portal {
  /** Pose des Portals (ohne Skalierung) – Grundlage aller Portal-Transformationen. */
  readonly group = new THREE.Group();
  private inner = new THREE.Group();
  readonly disc: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  private rimMat: THREE.ShaderMaterial;

  surface: Surface | null = null;
  u = 0; v = 0; roll = 0;
  readonly center = new THREE.Vector3();
  readonly normal = new THREE.Vector3();

  private anim = { t: 1, dir: 1 }; // dir 1 = öffnen, −1 = schließen

  readonly color: PortalColor;

  constructor(color: PortalColor, scene: THREE.Scene) {
    this.color = color;
    const c = new THREE.Color(COLORS[color]);
    this.disc = new THREE.Mesh(DISC_GEO, new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: discFrag,
      uniforms: { map: { value: null }, res: { value: new THREE.Vector2(1, 1) }, live: { value: 0 },
        color: { value: c }, time: { value: 0 } },
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    this.rimMat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: rimFrag, transparent: true, depthWrite: false, toneMapped: false,
      side: THREE.DoubleSide, // Rand auch von hinten sichtbar: zeigt Deckenportale aus der Vogelperspektive
      uniforms: { color: { value: c }, time: { value: 0 } },
    });
    const rim = new THREE.Mesh(RIM_GEO, this.rimMat);
    rim.renderOrder = 1;
    this.disc.userData.portal = this;
    this.inner.scale.set(PORTAL.hw, PORTAL.hh, 1);
    this.inner.add(this.disc, rim);
    this.group.add(this.inner);
    this.group.visible = false;
    scene.add(this.group);
  }

  get placed() { return this.surface !== null; }

  /** Portal an (u, v) in Flächenkoordinaten setzen, um `roll` in der Ebene gedreht. */
  place(s: Surface, u: number, v: number, roll: number, animate = true) {
    Object.assign(this, { surface: s, u, v, roll });
    s.mesh.updateWorldMatrix(true, false);
    const m = s.mesh.matrixWorld.clone()
      .multiply(new THREE.Matrix4().makeTranslation(u, v, LIFT))
      .multiply(new THREE.Matrix4().makeRotationZ(roll));
    m.decompose(this.group.position, this.group.quaternion, new THREE.Vector3());
    this.group.updateMatrixWorld(true);
    this.center.copy(this.group.position);
    this.normal.set(0, 0, 1).applyQuaternion(this.group.quaternion);
    this.group.visible = true;
    if (animate) this.anim = { t: 0, dir: 1 };
  }

  /** Sofort logisch entfernt, optisch mit Schließanimation. */
  remove() {
    if (!this.surface) return;
    this.surface = null;
    this.anim = { t: 1, dir: -1 };
  }

  update(dt: number, time: number) {
    const a = this.anim;
    a.t = Math.min(1, Math.max(0, a.t + (a.dir * dt) / 0.35));
    const s = a.dir > 0 ? easeOutBack(a.t) : a.t * a.t;
    this.inner.scale.set(PORTAL.hw * s, PORTAL.hh * s, 1);
    if (a.dir < 0 && a.t === 0) this.group.visible = false;
    this.disc.material.uniforms.time.value = time;
    this.rimMat.uniforms.time.value = time;
  }
}

// ------------------------------------------------------------------ Platzprüfung

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** n Punkte auf dem Ellipsenrand (Flächenkoordinaten), optional vergrößert. */
function rim(u: number, v: number, roll: number, n = 32, grow = 1) {
  const c = Math.cos(roll), s = Math.sin(roll), pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = Math.cos(a) * PORTAL.hw * grow, y = Math.sin(a) * PORTAL.hh * grow;
    pts.push([u + x * c - y * s, v + x * s + y * c]);
  }
  return pts;
}

function inEllipse(px: number, py: number, u: number, v: number, roll: number) {
  const c = Math.cos(roll), s = Math.sin(roll), dx = px - u, dy = py - v;
  const x = dx * c + dy * s, y = -dx * s + dy * c;
  return (x / PORTAL.hw) ** 2 + (y / PORTAL.hh) ** 2 < 1;
}

function overlaps(a: { u: number; v: number; roll: number }, b: { u: number; v: number; roll: number }) {
  return inEllipse(a.u, a.v, b.u, b.v, b.roll) || inEllipse(b.u, b.v, a.u, a.v, a.roll)
    || rim(a.u, a.v, a.roll, 32, 1.05).some(([x, y]) => inEllipse(x, y, b.u, b.v, b.roll));
}

/** Liegt das Portal auf einem dunklen (nicht portalfähigen) Feld derselben Ebene? */
function onDarkPanel(s: Surface, u: number, v: number, roll: number, surfaces: Surface[]) {
  const dark = surfaces.filter((o) => !o.portalable && o.n.dot(s.n) > 0.999
    && Math.abs(o.c.clone().sub(s.c).dot(s.n)) < 0.05);
  if (!dark.length) return false;
  const pts = [[u, v] as [number, number], ...rim(u, v, roll, 32, 1.04)]
    .map(([x, y]) => new THREE.Vector3(x, y, 0).applyMatrix4(s.mesh.matrixWorld));
  return dark.some((o) => pts.some((p) => {
    const l = o.mesh.worldToLocal(p.clone());
    return Math.abs(l.x) < o.w / 2 && Math.abs(l.y) < o.h / 2;
  }));
}

/**
 * Wo darf ein Portal hin? Ellipse wird an Kanten nach innen geschoben und vom anderen Portal
 * weggeschoben. null = auf dieser Fläche ist kein Platz (zu klein, dunkles Feld, blockiert).
 * `upWorld` legt die Ausrichtung fest (Wand: Weltachse oben, Boden: Blickrichtung der Kamera).
 */
export function fitPortal(s: Surface, hit: THREE.Vector3, upWorld: THREE.Vector3, other: Portal, surfaces: Surface[]) {
  if (!s.portalable) return null;
  const inv = s.mesh.matrixWorld.clone().invert();
  const p = hit.clone().applyMatrix4(inv);
  const up = upWorld.clone().transformDirection(inv);
  const roll = Math.atan2(-up.x, up.y);
  const c = Math.cos(roll), sn = Math.sin(roll);
  // Achsenparallele Ausdehnung der gedrehten Ellipse.
  const ex = Math.hypot(PORTAL.hw * c, PORTAL.hh * sn), ey = Math.hypot(PORTAL.hw * sn, PORTAL.hh * c);
  const mx = s.w / 2 - ex, my = s.h / 2 - ey;
  if (mx < 0 || my < 0) return null;
  const fit = { u: clamp(p.x, -mx, mx), v: clamp(p.y, -my, my), roll };

  if (other.surface === s) {
    for (let i = 0; i < 30 && overlaps(fit, other); i++) {
      let dx = fit.u - other.u, dy = fit.v - other.v;
      const l = Math.hypot(dx, dy);
      if (l < 1e-6) { dx = 1; dy = 0; } else { dx /= l; dy /= l; }
      fit.u = clamp(fit.u + dx * 0.1, -mx, mx);
      fit.v = clamp(fit.v + dy * 0.1, -my, my);
    }
    if (overlaps(fit, other)) return null;
  }
  if (onDarkPanel(s, fit.u, fit.v, fit.roll, surfaces)) return null;
  return fit;
}

/** Fläche finden, auf der ein Weltpunkt mit Normale n liegt (für Startportale). */
export function surfaceAt(surfaces: Surface[], point: THREE.Vector3, n: THREE.Vector3) {
  return surfaces.find((s) => s.portalable && s.n.dot(n) > 0.99 && Math.abs(point.clone().sub(s.c).dot(s.n)) < 0.02
    && (() => { const l = s.mesh.worldToLocal(point.clone()); return Math.abs(l.x) <= s.w / 2 && Math.abs(l.y) <= s.h / 2; })());
}
