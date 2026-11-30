import * as THREE from 'three';

/**
 * Halbachsen der Portal-Ellipse (m) in der 2,5D-Ansicht: hw entlang der Wand (= halbe Öffnung der
 * 2D-Physik), hh in die Raumtiefe.
 */
export const PORTAL = { hw: 1, hh: 1.25 } as const;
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

  placed = false;
  /** false = in dieser Ansicht nicht zeichnen (flaches 2D zeigt die Portale als Leiste). */
  enabled = true;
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

  /** Portal auf einen Rahmen setzen (lokal Z = Normale, X/Y = Ellipsenachsen), z. B. aus frame2d. */
  pose(frame: THREE.Matrix4, animate = true) {
    frame.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, LIFT))
      .decompose(this.group.position, this.group.quaternion, new THREE.Vector3());
    this.group.updateMatrixWorld(true);
    this.center.copy(this.group.position);
    this.normal.set(0, 0, 1).applyQuaternion(this.group.quaternion);
    this.placed = true;
    if (animate) this.anim = { t: 0, dir: 1 };
  }

  /** Sofort logisch entfernt, optisch mit Schließanimation. */
  remove() {
    if (!this.placed) return;
    this.placed = false;
    this.anim = { t: 1, dir: -1 };
  }

  update(dt: number, time: number) {
    const a = this.anim;
    a.t = Math.min(1, Math.max(0, a.t + (a.dir * dt) / 0.35));
    const s = a.dir > 0 ? easeOutBack(a.t) : a.t * a.t;
    this.inner.scale.set(PORTAL.hw * s, PORTAL.hh * s, 1);
    this.group.visible = this.enabled && (this.placed || a.t > 0);
    this.disc.material.uniforms.time.value = time;
    this.rimMat.uniforms.time.value = time;
  }
}
