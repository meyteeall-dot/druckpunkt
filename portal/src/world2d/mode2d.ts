import * as THREE from 'three';
import RAPIER from '@dimforge/rapier2d-compat';
import { FixedLoop } from '../core/loop';
import { angle2d, frame2d, portalRotation, portalTransform } from '../core/portalMath';
import { gravityNow, state, type Kind } from '../core/state';
import { toast } from '../ui/toast';
import { buildColliders, drawLevel, ROOM2, SEGS, type Seg } from './level2d';

/*
 * 2D-Modus (Seitenansicht). Gleiche Portal-Logik wie 3D: Portale sitzen auf Wandabschnitten,
 * Teleport über portalTransform/portalRotation aus core/portalMath (2D-Rahmen via frame2d),
 * Rapier2D-Hooks schalten die Wand hinter der Öffnung ab, Klone zeigen halb Durchgestecktes.
 */

const HL = 1;                 // halbe Portallänge (m)
const REACH = 1.2, DEPTH = 2; // Portal-Tunnel vor/hinter der Öffnung
const MAX_SPEED = 30, MAX_THINGS = 60, MAX_THROW = 30, SPRING_W = 18;
const PORTAL_COLORS = { blue: 0x2f7bff, orange: 0xff8a3d } as const;
type Color = keyof typeof PORTAL_COLORS;
const V2 = (x = 0, y = 0) => new THREE.Vector2(x, y);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

// ------------------------------------------------------------------ Objekte

interface Thing { kind: Kind; dynamic: boolean; body: RAPIER.RigidBody; mesh: THREE.Object3D; r: number }

/** Umriss je Objektart (Ursprung = Körperursprung); Kreise gesondert. */
const SHAPES: Record<Exclude<Kind, 'sphere'>, [number, number][]> = {
  cube: [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]],
  ramp: [[-2, 0], [2, 0], [2, 1.5]],
  slope: [[-1, 0], [1, 0], [1, 2]],
  block: [[-1.5, 0], [1.5, 0], [1.5, 1.5], [-1.5, 1.5]],
};
const MAT = {
  cube: new THREE.MeshBasicMaterial({ color: 0x9aa3b2 }),
  sphere: new THREE.MeshBasicMaterial({ color: 0x2c3340 }),
  part: new THREE.MeshBasicMaterial({ color: 0xf4f6f9 }),
  edge: new THREE.LineBasicMaterial({ color: 0x8a93a3 }),
  mark: new THREE.MeshBasicMaterial({ color: 0xc8ced8 }),
};

function makeMesh(kind: Kind) {
  const g = new THREE.Group();
  if (kind === 'sphere') {
    g.add(new THREE.Mesh(new THREE.CircleGeometry(0.45, 40), MAT.sphere));
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), MAT.mark); // zeigt die Drehung
    dot.position.set(0.25, 0, 0.01);
    g.add(dot);
    return g;
  }
  const pts = SHAPES[kind].map(([x, y]) => V2(x, y));
  g.add(new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts)), kind === 'cube' ? MAT.cube : MAT.part));
  g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), MAT.edge));
  return g;
}

function makeCollider(kind: Kind) {
  if (kind === 'sphere') return RAPIER.ColliderDesc.ball(0.45).setRestitution(0.35).setFriction(0.4);
  const pts = SHAPES[kind];
  const d = RAPIER.ColliderDesc.convexHull(new Float32Array(pts.flat()))!;
  return d.setFriction(0.6);
}

// ------------------------------------------------------------------ Portale

/** Weicher Schein: Alpha fällt von der Wand in den Raum hinein und zu den Enden hin ab. */
const GLOW = (() => {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d')!;
  for (let x = 0; x < 64; x++) {
    const edge = Math.sin((x / 63) * Math.PI) ** 0.6;
    const grad = g.createLinearGradient(0, 64, 0, 0); // unten = Wand
    grad.addColorStop(0, `rgba(255,255,255,${edge})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(x, 0, 1, 64);
  }
  return new THREE.CanvasTexture(c);
})();

class Portal2 {
  seg: Seg | null = null;
  s = 0;
  readonly frame = new THREE.Matrix4();
  readonly inv = new THREE.Matrix4();
  readonly group = new THREE.Group();
  private bar: THREE.Group;
  private t = 1;

  constructor(readonly color: Color, scene: THREE.Scene) {
    const c = PORTAL_COLORS[color];
    this.bar = new THREE.Group();
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2 * HL + 0.3, 0.9),
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, depthWrite: false, map: GLOW }));
    glow.position.y = 0.42;
    const core = new THREE.Mesh(new THREE.PlaneGeometry(2 * HL, 0.16), new THREE.MeshBasicMaterial({ color: c }));
    const shine = new THREE.Mesh(new THREE.PlaneGeometry(2 * HL - 0.2, 0.04), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    shine.position.z = 0.01;
    this.bar.add(glow, core, shine);
    this.group.add(this.bar);
    this.group.visible = false;
    scene.add(this.group);
  }

  get placed() { return this.seg !== null; }

  place(seg: Seg, s: number, animate = true) {
    this.seg = seg; this.s = s;
    const c = seg.a.clone().addScaledVector(seg.t, s);
    frame2d(c.x, c.y, seg.n.x, seg.n.y, this.frame);
    this.inv.copy(this.frame).invert();
    this.group.position.set(c.x + seg.n.x * 0.06, c.y + seg.n.y * 0.06, 0.8);
    this.group.rotation.z = Math.atan2(seg.t.y, seg.t.x);
    this.group.visible = true;
    if (animate) this.t = 0;
  }

  remove() { this.seg = null; this.group.visible = false; }

  /** Lokale Koordinaten: x = entlang der Öffnung, z = Abstand vor der Wand. */
  local(x: number, y: number) { return new THREE.Vector3(x, y, 0).applyMatrix4(this.inv); }

  update(dt: number, time: number) {
    this.t = Math.min(1, this.t + dt / 0.3);
    const e = 1 + 2.4 * (this.t - 1) ** 3 + 1.4 * (this.t - 1) ** 2; // easeOutBack
    this.bar.scale.set(Math.max(0.001, e), 1 + 0.06 * Math.sin(time * 6), 1);
  }
}

/** Passt ein Portal auf das Segment? Am Rand nach innen schieben, dem anderen Portal ausweichen. */
function fit(seg: Seg, s: number, other: Portal2): number | null {
  if (!seg.portalable || seg.len < 2 * HL) return null;
  let v = clamp(s, HL, seg.len - HL);
  if (other.seg === seg && Math.abs(v - other.s) < 2 * HL) {
    v = v >= other.s ? other.s + 2 * HL : other.s - 2 * HL;
    if (v < HL || v > seg.len - HL) return null;
  }
  return v;
}

// ------------------------------------------------------------------ Modus

export async function createMode2D(onFrame: (dt: number, objects: number, paused: boolean) => void) {
  await RAPIER.init();

  const canvas = document.createElement('canvas');
  canvas.id = 'scene2d';
  canvas.hidden = true;
  document.getElementById('scene')!.after(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdde2ea);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  drawLevel(scene);

  const world = new RAPIER.World({ x: 0, y: -gravityNow() });
  const segOf = buildColliders(RAPIER, world);
  const loop = new FixedLoop();
  const things: Thing[] = [];
  const byCollider = new Map<number, Thing>();
  const portals = { blue: new Portal2('blue', scene), orange: new Portal2('orange', scene) };
  const pair = [portals.blue, portals.orange] as const;
  const other = (p: Portal2) => (p === portals.blue ? portals.orange : portals.blue);

  // ---------------- Objekte
  function spawn(kind: Kind, x: number, y: number, rot = 0) {
    if (things.length >= MAX_THINGS) { toast(`Objektlimit erreicht (${MAX_THINGS}). Lösche zuerst etwas.`); return; }
    const dynamic = kind === 'cube' || kind === 'sphere';
    const body = world.createRigidBody((dynamic ? RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true)
      : RAPIER.RigidBodyDesc.kinematicPositionBased()).setTranslation(x, y).setRotation(rot));
    const cd = makeCollider(kind);
    if (dynamic) cd.setActiveHooks(RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS);
    const col = world.createCollider(cd, body);
    const mesh = makeMesh(kind);
    scene.add(mesh);
    const t: Thing = { kind, dynamic, body, mesh, r: kind === 'sphere' ? 0.45 : 0.57 };
    mesh.traverse((o) => (o.userData.thing = t));
    things.push(t);
    byCollider.set(col.handle, t);
  }
  function remove(t: Thing) {
    const i = things.indexOf(t);
    if (i < 0) return;
    things.splice(i, 1);
    byCollider.delete(t.body.collider(0).handle);
    world.removeRigidBody(t.body);
    scene.remove(t.mesh);
    dropClone(t);
    if (held?.thing === t) held = null;
  }

  function populate() {
    const at = (p: Portal2, segIndex: number, s: number) => { const v = fit(SEGS[segIndex], s, other(p)); if (v !== null) p.place(SEGS[segIndex], v); };
    at(portals.blue, 3, 2.5);    // Boden zwischen x = 2 und 7
    at(portals.orange, 7, 4);    // linke Wand, y = 5
    spawn('cube', 4.5, 3.5);     // fällt gleich ins blaue Portal
    spawn('cube', -11, 0.4); spawn('cube', -11, 1.2);
    spawn('sphere', 10, 4.5); spawn('sphere', 0, 0.45);
  }

  // ---------------- Teleport (wie 3D, nur 2D-Rahmen)
  const open = new Map<number, Seg[]>();
  const side = new WeakMap<Thing, number[]>();
  const events = new RAPIER.EventQueue(true);
  const hooks: RAPIER.PhysicsHooks = {
    filterContactPair: (c1, c2) => {
      const o = open.get(c1) ?? open.get(c2), s = segOf.get(c1) ?? segOf.get(c2);
      return o && s && o.includes(s) ? null : RAPIER.SolverFlags.COMPUTE_IMPULSE;
    },
    filterIntersectionPair: () => true,
  };
  const live = () => portals.blue.placed && portals.orange.placed;

  function beforeStep() {
    open.clear();
    if (!live()) return;
    for (const [h, t] of byCollider) {
      if (!t.dynamic) continue;
      const p = t.body.translation();
      const segs = pair.filter((pt) => { const l = pt.local(p.x, p.y); return l.z < REACH && l.z > -DEPTH && Math.abs(l.x) < HL; })
        .map((pt) => pt.seg!);
      if (segs.length) open.set(h, segs);
    }
  }

  function afterStep() {
    for (const t of things) {
      if (!t.dynamic) continue;
      let p = t.body.translation();
      const prev = side.get(t);
      if (live() && prev) {
        for (let i = 0; i < 2; i++) {
          const l = pair[i].local(p.x, p.y);
          if (prev[i] > 0 && l.z <= 0 && Math.abs(l.x) < HL) { teleport(t, pair[i]); p = t.body.translation(); break; }
        }
      }
      side.set(t, pair.map((pt) => (pt.placed ? pt.local(p.x, p.y).z : 1)));
      const v = t.body.linvel(), sp = Math.hypot(v.x, v.y);
      if (sp > MAX_SPEED) t.body.setLinvel({ x: (v.x * MAX_SPEED) / sp, y: (v.y * MAX_SPEED) / sp }, true);
      if (p.y < -20 || Math.abs(p.x) > 40) remove(t);
    }
  }

  function teleport(t: Thing, from: Portal2) {
    const M = portalTransform(from.frame, other(from).frame), R = portalRotation(M);
    const b = t.body, p = b.translation(), v = b.linvel();
    const np = new THREE.Vector3(p.x, p.y, 0).applyMatrix4(M);
    const nv = new THREE.Vector3(v.x, v.y, 0).applyQuaternion(R);
    b.setTranslation({ x: np.x, y: np.y }, true);
    b.setRotation(b.rotation() + angle2d(M), true);
    b.setLinvel({ x: nv.x, y: nv.y }, true); // Winkelgeschwindigkeit bleibt (Drehung um dieselbe Achse)
    dropClone(t);
    if (held?.thing === t) { t.body.setAngularDamping(0.05); held = null; }
  }

  // ---------------- Klone halb durchgesteckter Objekte
  const clones = new Map<Thing, { mesh: THREE.Object3D; from: Portal2 }>();
  function dropClone(t: Thing) { const c = clones.get(t); if (c) { scene.remove(c.mesh); clones.delete(t); } }
  function syncClones() {
    for (const t of things) {
      if (!t.dynamic) continue;
      const p = t.mesh.position;
      const from = live() ? pair.find((pt) => { const l = pt.local(p.x, p.y); return Math.abs(l.z) < t.r && Math.abs(l.x) < HL; }) : undefined;
      let c = clones.get(t);
      if (c && c.from !== from) { dropClone(t); c = undefined; }
      if (!from) continue;
      if (!c) { c = { mesh: makeMesh(t.kind), from }; scene.add(c.mesh); clones.set(t, c); }
      const M = portalTransform(from.frame, other(from).frame);
      const np = p.clone().setZ(0).applyMatrix4(M);
      c.mesh.position.set(np.x, np.y, 0);
      c.mesh.rotation.z = t.mesh.rotation.z + angle2d(M);
    }
  }

  // ---------------- Kamera (Pan + Zoom)
  const view = { x: 0, y: ROOM2.h / 2, h: ROOM2.h + 2 };
  let W = 1, H = 1;
  const fitView = () => { view.x = 0; view.y = ROOM2.h / 2; view.h = Math.max(ROOM2.h + 2, (ROOM2.w + 2) / (W / H)); };
  const toWorld = (px: number, py: number) => V2(view.x + (px / W - 0.5) * view.h * (W / H), view.y - (py / H - 0.5) * view.h);
  function applyView() {
    view.h = clamp(view.h, 4, 70);
    view.x = clamp(view.x, -ROOM2.w / 2, ROOM2.w / 2);
    view.y = clamp(view.y, 0, ROOM2.h);
    const a = W / H;
    Object.assign(cam, { left: view.x - (view.h * a) / 2, right: view.x + (view.h * a) / 2, top: view.y + view.h / 2, bottom: view.y - view.h / 2 });
    cam.updateProjectionMatrix();
  }
  function resize() {
    W = innerWidth; H = innerHeight;
    renderer.setSize(W, H, false);
    applyView();
  }
  addEventListener('resize', () => { if (!canvas.hidden) resize(); });

  // ---------------- Werkzeuge
  const ray = new THREE.Raycaster();
  const pick = (px: number, py: number) => {
    ray.setFromCamera(new THREE.Vector2((px / W) * 2 - 1, -(py / H) * 2 + 1), cam);
    const hit = ray.intersectObjects(things.map((t) => t.mesh), true)[0];
    return hit ? (hit.object.userData.thing as Thing) : null;
  };
  const tol = () => Math.max(0.6, (40 / H) * view.h); // Tipp-Toleranz: ~40 px

  /** Nächster Wandabschnitt, vor dessen Vorderseite der Punkt liegt. */
  function nearestSeg(p: THREE.Vector2) {
    let best: { seg: Seg; s: number; d: number } | null = null;
    for (const seg of SEGS) {
      const s = clamp(p.clone().sub(seg.a).dot(seg.t), 0, seg.len);
      const q = seg.a.clone().addScaledVector(seg.t, s), off = p.clone().sub(q);
      if (off.dot(seg.n) < -0.05) continue;
      const d = off.length();
      if (!best || d < best.d) best = { seg, s, d };
    }
    return best && best.d < tol() ? best : null;
  }
  function placePortal(color: Color, p: THREE.Vector2, quiet = false) {
    const hit = nearestSeg(p);
    if (!hit) { if (!quiet) toast('Tippe nah an eine Wand'); return; }
    if (!hit.seg.portalable) { if (!quiet) toast('Diese Fläche nimmt keine Portale an'); return; }
    const s = fit(hit.seg, hit.s, other(portals[color]));
    if (s === null) { if (!quiet) toast('Hier ist kein Platz für ein Portal'); return; }
    portals[color].place(hit.seg, s, !quiet);
  }
  const portalAt = (p: THREE.Vector2) => pair.find((pt) => {
    if (!pt.placed) return false;
    const l = pt.local(p.x, p.y);
    return Math.abs(l.x) < HL && Math.abs(l.z) < tol();
  });

  interface Held { thing: Thing; local: THREE.Vector2; target: THREE.Vector2; trail: { t: number; p: THREE.Vector2 }[] }
  let held: Held | null = null;
  let dragPortal: Portal2 | null = null;
  let lastTap = 0;

  function toolDown(px: number, py: number): boolean {
    const p = toWorld(px, py);
    if (state.tool !== 'spawn' && state.tool !== 'delete') {
      const pt = portalAt(p);
      if (pt) { dragPortal = pt; return true; }
    }
    if (state.tool !== 'grab') return false;
    const t = pick(px, py);
    if (!t) return false;
    const b = t.body.translation(), r = t.body.rotation();
    // Greifpunkt im Körpersystem
    const local = p.clone().sub(V2(b.x, b.y)).rotateAround(V2(), -r);
    held = { thing: t, local, target: p, trail: [] };
    if (t.dynamic) t.body.setAngularDamping(5);
    return true;
  }
  function toolMove(px: number, py: number) {
    const p = toWorld(px, py);
    if (dragPortal) { placePortal(dragPortal.color, p, true); return; }
    if (!held) return;
    held.target = p;
    if (!held.thing.dynamic) {
      const n = p.clone().sub(held.local.clone().rotateAround(V2(), held.thing.body.rotation()));
      held.thing.body.setNextKinematicTranslation({ x: n.x, y: n.y });
    }
    const now = performance.now();
    held.trail.push({ t: now, p: p.clone() });
    while (held.trail.length > 2 && now - held.trail[0].t > 100) held.trail.shift();
  }
  const swipe = (h: Held) => {
    const a = h.trail[0], z = h.trail[h.trail.length - 1];
    if (!a || !z || z.t - a.t <= 10 || performance.now() - z.t >= 80) return null;
    return z.p.clone().sub(a.p).divideScalar((z.t - a.t) / 1000).clampLength(0, MAX_THROW);
  };
  function toolUp(moved: boolean, px: number, py: number) {
    if (dragPortal) {
      if (!moved && (state.tool === 'blue' || state.tool === 'orange')) placePortal(state.tool, toWorld(px, py));
      dragPortal = null;
      return;
    }
    const h = held;
    held = null;
    if (!h) return;
    const b = h.thing.body;
    if (!h.thing.dynamic) { if (!moved) b.setNextKinematicRotation(b.rotation() + Math.PI / 4); return; }
    b.setAngularDamping(0.05);
    const v = swipe(h);
    if (v) b.setLinvel({ x: v.x, y: v.y }, true);
  }
  function tap(px: number, py: number, button: number, mouse: boolean) {
    const p = toWorld(px, py);
    if (button === 2) { placePortal('orange', p); return; }
    if (button !== 0) return;
    if (state.tool === 'blue' || state.tool === 'orange') placePortal(state.tool, p);
    else if (state.tool === 'delete') { const t = pick(px, py); if (t) remove(t); else portalAt(p)?.remove(); }
    else if (state.tool === 'spawn') spawnAt(p);
    else if (mouse) placePortal('blue', p);
    else if (performance.now() - lastTap < 350) { fitView(); applyView(); } // Doppeltipp ins Leere: ganzer Raum
    lastTap = performance.now();
  }
  function spawnAt(p: THREE.Vector2) {
    const k = state.spawnKind;
    if (k === 'cube' || k === 'sphere') { spawn(k, p.x, p.y); return; }
    // Bauteile auf die Fläche darunter stellen
    const hit = world.castRay(new RAPIER.Ray({ x: p.x, y: p.y }, { x: 0, y: -1 }), 30, true);
    spawn(k, p.x, hit ? p.y - hit.timeOfImpact : p.y);
  }

  /** Greiffeder vor jedem Physikschritt (wie 3D). */
  function spring(dt: number) {
    const h = held;
    if (!h?.thing.dynamic || dt <= 0) return;
    const b = h.thing.body, tr = b.translation();
    const anchor = h.local.clone().rotateAround(V2(), b.rotation()).add(V2(tr.x, tr.y));
    const v = b.linvel(), m = b.mass(), w = SPRING_W;
    const a = h.target.clone().sub(anchor).multiplyScalar(w * w).sub(V2(v.x, v.y).multiplyScalar(2 * w));
    a.y += gravityNow();
    b.applyImpulseAtPoint({ x: a.x * m * dt, y: a.y * m * dt }, { x: anchor.x, y: anchor.y }, true);
  }

  // ---------------- Flugbahn-Vorschau
  const trajGeo = new THREE.BufferGeometry();
  trajGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3));
  // Strichlänge fortlaufend über alle Stücke, sonst beginnt jedes kurze Stück mit einem Strich.
  trajGeo.setAttribute('lineDistance', new THREE.BufferAttribute(new Float32Array(600), 1));
  const traj = new THREE.LineSegments(trajGeo, new THREE.LineDashedMaterial({ color: 0x1b2030, dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.7 }));
  traj.frustumCulled = false;
  scene.add(traj);
  function showTrajectory() {
    const h = held;
    traj.visible = !!h?.thing.dynamic;
    if (!h || !traj.visible) return;
    const tr = h.thing.body.translation(), lv = h.thing.body.linvel();
    const p = new THREE.Vector3(tr.x, tr.y, 0), v = new THREE.Vector3();
    const sv = swipe(h);
    v.set(sv ? sv.x : lv.x, sv ? sv.y : lv.y, 0);
    const pos = trajGeo.attributes.position as THREE.BufferAttribute, dt = 1 / 60;
    const dist = trajGeo.attributes.lineDistance as THREE.BufferAttribute;
    let n = 0, jumps = 0, D = 0;
    const line = (a: THREE.Vector3, b: THREE.Vector3) => {
      dist.setX(n, D); pos.setXYZ(n++, a.x, a.y, 0.9);
      D += a.distanceTo(b);
      dist.setX(n, D); pos.setXYZ(n++, b.x, b.y, 0.9);
    };
    for (let i = 0; i < 240 && n < 598; i++) {
      v.y -= gravityNow() * dt;
      const q = p.clone().addScaledVector(v, dt);
      const from = live() && jumps < 3 ? pair.find((pt) => {
        const a = pt.local(p.x, p.y), b = pt.local(q.x, q.y);
        if (!(a.z > 0 && b.z <= 0)) return false;
        return Math.abs(a.x + (b.x - a.x) * (a.z / (a.z - b.z))) < HL;
      }) : undefined;
      if (from) {
        const M = portalTransform(from.frame, other(from).frame);
        line(p, q); // bis zur Ebene (kleiner Überstand ist unsichtbar unter der Wand)
        p.applyMatrix4(M); v.applyQuaternion(portalRotation(M)); jumps++;
        continue;
      }
      const seg = q.clone().sub(p);
      const hit = world.castRay(new RAPIER.Ray({ x: p.x, y: p.y }, { x: seg.x, y: seg.y }), 1, true, undefined, undefined, undefined, h.thing.body);
      if (hit) { line(p, p.clone().addScaledVector(seg, hit.timeOfImpact)); break; }
      line(p, q);
      p.copy(q);
    }
    trajGeo.setDrawRange(0, n);
    pos.needsUpdate = dist.needsUpdate = true;
  }

  // ---------------- Eingabe: Werkzeug zuerst, sonst Pan; 2 Finger = Pinch-Zoom + Pan; Rad = Zoom
  const pts = new Map<number, { x: number; y: number }>();
  let first = { id: -1, x: 0, y: 0, button: 0 }, moved = false, toolOwns = false;
  let pinch: { cx: number; cy: number; d: number } | null = null;
  const pinchState = () => { const [a, b] = [...pts.values()]; return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y) }; };
  function zoomAt(f: number, px: number, py: number) {
    const w = toWorld(px, py);
    view.h *= f;
    view.h = clamp(view.h, 4, 70);
    const w2 = toWorld(px, py);
    view.x += w.x - w2.x; view.y += w.y - w2.y;
    applyView();
  }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      first = { id: e.pointerId, x: e.clientX, y: e.clientY, button: e.button };
      moved = false;
      toolOwns = e.button === 0 && toolDown(e.clientX, e.clientY);
    } else { moved = true; pinch = pinchState(); }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (!moved && Math.hypot(e.clientX - first.x, e.clientY - first.y) > 6) moved = true;
    if (toolOwns) { if (e.pointerId === first.id) toolMove(e.clientX, e.clientY); return; }
    if (pts.size >= 2 && pinch) {
      const now = pinchState();
      view.x -= ((now.cx - pinch.cx) / H) * view.h; view.y += ((now.cy - pinch.cy) / H) * view.h;
      if (now.d > 0) zoomAt(pinch.d / now.d, now.cx, now.cy); else applyView();
      pinch = now;
    } else {
      view.x -= (dx / H) * view.h; view.y += (dy / H) * view.h;
      applyView();
    }
  });
  const up = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId)) return;
    if (toolOwns) { if (e.pointerId === first.id) { toolUp(moved, e.clientX, e.clientY); toolOwns = false; } }
    else if (pts.size === 0 && !moved && e.type === 'pointerup') tap(e.clientX, e.clientY, first.button, e.pointerType === 'mouse');
    pinch = pts.size === 2 ? pinchState() : null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)), e.clientX, e.clientY); }, { passive: false });

  // ---------------- Hauptschleife
  let last = performance.now(), g = gravityNow();
  function frame(now: number) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (gravityNow() !== g) { g = gravityNow(); world.gravity = { x: 0, y: -g }; things.forEach((t) => t.body.wakeUp()); }
    loop.timeScale = state.timeScale;
    loop.advance(dt, (h) => {
      spring(h);
      beforeStep();
      world.timestep = h;
      world.step(events, hooks);
      afterStep();
    });
    for (const t of things) {
      const p = t.body.translation();
      t.mesh.position.set(p.x, p.y, 0);
      t.mesh.rotation.z = t.body.rotation();
    }
    syncClones();
    showTrajectory();
    pair.forEach((pt) => pt.update(dt, now / 1000));
    renderer.render(scene, cam);
    onFrame(dt, things.length, loop.paused);
  }

  populate();
  return {
    loop,
    start() { canvas.hidden = false; resize(); if (!view.h || view.h === ROOM2.h + 2) fitView(); applyView(); last = performance.now(); renderer.setAnimationLoop(frame); },
    stop() { renderer.setAnimationLoop(null); canvas.hidden = true; },
    reset() { [...things].forEach(remove); pair.forEach((pt) => pt.remove()); populate(); },
  };
}
