import * as THREE from 'three';
import RAPIER from '@dimforge/rapier2d-compat';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FixedLoop } from '../core/loop';
import { angle2d, frame2d, portalRotation, portalTransform } from '../core/portalMath';
import { gravityNow, state, type Kind, type View } from '../core/state';
import { Portal } from '../render/portal';
import { toast } from '../ui/toast';
import { buildColliders, DEPTH, fit, HL, SEGS, type Seg } from './level';

/*
 * 2D-Simulation (Seitenansicht, Rapier2D). Portale sitzen auf Wandsegmenten; Teleport über
 * portalTransform/portalRotation (2D-Rahmen via frame2d). Rapier-Hooks schalten die Wand hinter der
 * Öffnung ab, Klone zeigen halb Durchgestecktes. Dargestellt wird alles als 3D-Körper mit Tiefe:
 * flaches 2D schaut frontal darauf, 2,5D schräg (dann mit echter Portal-Durchsicht).
 */

const REACH = 1.2, BEHIND = 2;   // Portal-Tunnel vor/hinter der Öffnung (m)
const MAX_SPEED = 30, MAX_THINGS = 60, MAX_THROW = 30, SPRING_W = 18;
export { MAX_THINGS };
type Color = 'blue' | 'orange';
const COLORS: Record<Color, number> = { blue: 0x2f7bff, orange: 0xff8a3d };
const V2 = (x = 0, y = 0) => new THREE.Vector2(x, y);

// ------------------------------------------------------------------ Objekte

export interface Thing { kind: Kind; dynamic: boolean; body: RAPIER.RigidBody; mesh: THREE.Object3D; r: number }

/** Umriss je Objektart (Ursprung = Körperursprung, Bauteile stehen auf y = 0). */
const SHAPES: Record<Exclude<Kind, 'sphere' | 'cube'>, [number, number][]> = {
  ramp: [[-2, 0], [2, 0], [2, 1.5]],
  slope: [[-1, 0], [1, 0], [1, 2]],
  block: [[-1.5, 0], [1.5, 0], [1.5, 1.5], [-1.5, 1.5]],
};
const MAT = {
  cube: new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.55 }),
  sphere: new THREE.MeshStandardMaterial({ color: 0x2c3340, roughness: 0.3, metalness: 0.2 }),
  part: new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.85 }),
  mark: new THREE.MeshStandardMaterial({ color: 0xd5dae2, roughness: 0.4 }),
};
const GEO = {
  cube: new RoundedBoxGeometry(0.8, 0.8, 0.8, 3, 0.07),
  sphere: new THREE.SphereGeometry(0.45, 32, 16),
  mark: new THREE.SphereGeometry(0.08, 12, 8),
  ...Object.fromEntries(Object.entries(SHAPES).map(([k, pts]) => [k,
    new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => V2(x, y))), { depth: DEPTH - 0.3, bevelEnabled: false })
      .translate(0, 0, -(DEPTH - 0.3) / 2)])),
} as unknown as Record<Kind | 'mark', THREE.BufferGeometry>;

function makeMesh(kind: Kind) {
  const m = new THREE.Mesh(GEO[kind], kind === 'cube' ? MAT.cube : kind === 'sphere' ? MAT.sphere : MAT.part);
  m.castShadow = m.receiveShadow = true;
  if (kind === 'sphere') { // heller Punkt vorn zeigt die Drehung
    const dot = new THREE.Mesh(GEO.mark, MAT.mark);
    dot.position.set(0.25, 0, 0.36);
    m.add(dot);
  }
  return m;
}

function makeCollider(kind: Kind) {
  if (kind === 'sphere') return RAPIER.ColliderDesc.ball(0.45).setRestitution(0.35).setFriction(0.4);
  if (kind === 'cube') return RAPIER.ColliderDesc.cuboid(0.4, 0.4).setFriction(0.6);
  return RAPIER.ColliderDesc.convexHull(new Float32Array(SHAPES[kind].flat()))!.setFriction(0.6);
}

// ------------------------------------------------------------------ Portale

/** Weicher Schein für die flache 2D-Leiste: Alpha fällt von der Wand weg und zu den Enden hin ab. */
const GLOW = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  for (let x = 0; x < 64; x++) {
    const edge = Math.sin((x / 63) * Math.PI) ** 0.6;
    const grad = g.createLinearGradient(0, 64, 0, 0);
    grad.addColorStop(0, `rgba(255,255,255,${edge})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(x, 0, 1, 64);
  }
  return new THREE.CanvasTexture(c);
})();

/**
 * Ein Portal: Physik-Daten (Segment, Position, Rahmen) + zwei Darstellungen:
 * flaches 2D = leuchtende Leiste vorn, 2,5D = Ellipse auf der Wandfläche mit Durchsicht.
 */
export class Portal2 {
  seg: Seg | null = null;
  s = 0;
  readonly frame = new THREE.Matrix4();
  readonly inv = new THREE.Matrix4();
  readonly view: Portal;
  private bar = new THREE.Group();
  private t = 1;
  readonly color: Color;

  constructor(color: Color, scene: THREE.Scene) {
    this.color = color;
    this.view = new Portal(color, scene);
    const c = COLORS[color];
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2 * HL + 0.3, 0.9),
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, depthWrite: false, map: GLOW }));
    glow.position.y = 0.42;
    const core = new THREE.Mesh(new THREE.PlaneGeometry(2 * HL, 0.16), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    const shine = new THREE.Mesh(new THREE.PlaneGeometry(2 * HL - 0.2, 0.04), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    shine.position.z = 0.01;
    this.bar.add(glow, core, shine);
    this.bar.visible = false;
    scene.add(this.bar);
  }

  get placed() { return this.seg !== null; }

  place(seg: Seg, s: number, animate = true) {
    this.seg = seg; this.s = s;
    const c = seg.a.clone().addScaledVector(seg.t, s);
    frame2d(c.x, c.y, seg.n.x, seg.n.y, this.frame);
    this.inv.copy(this.frame).invert();
    // Leiste vorn auf der Raumkante (für die Frontalansicht), Ellipse auf der Wandfläche.
    this.bar.position.set(c.x + seg.n.x * 0.06, c.y + seg.n.y * 0.06, DEPTH / 2 + 0.05);
    this.bar.rotation.z = Math.atan2(seg.t.y, seg.t.x);
    this.view.pose(this.frame, animate);
    if (animate) this.t = 0;
  }

  remove() { this.seg = null; this.view.remove(); }

  /** Lokale Koordinaten: x = entlang der Öffnung, z = Abstand vor der Wand. */
  local(x: number, y: number) { return new THREE.Vector3(x, y, 0).applyMatrix4(this.inv); }

  update(dt: number, time: number, view: View) {
    this.t = Math.min(1, this.t + dt / 0.3);
    const e = 1 + 2.4 * (this.t - 1) ** 3 + 1.4 * (this.t - 1) ** 2; // easeOutBack
    this.bar.scale.set(Math.max(0.001, e), 1 + 0.06 * Math.sin(time * 6), 1);
    this.bar.visible = this.placed && view === '2d';
    this.view.enabled = view === '2.5d';
    this.view.update(dt, time);
  }
}

// ------------------------------------------------------------------ Simulation

export async function createSim(scene: THREE.Scene) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -gravityNow() });
  const segOf = buildColliders(RAPIER, world);
  const loop = new FixedLoop();
  const things: Thing[] = [];
  const byCollider = new Map<number, Thing>();
  const portals = { blue: new Portal2('blue', scene), orange: new Portal2('orange', scene) };
  const pair = [portals.blue, portals.orange] as const;
  const other = (p: Portal2) => (p === portals.blue ? portals.orange : portals.blue);
  const live = () => portals.blue.placed && portals.orange.placed;
  let tol = 0.6; // Tipp-Toleranz in Metern (setzt die Eingabe je nach Zoom)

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
    const at = (p: Portal2, i: number, s: number) => { const v = fit(SEGS[i], s, other(p)); if (v !== null) p.place(SEGS[i], v); };
    at(portals.blue, 3, 2.5);    // Boden zwischen x = 2 und 7
    at(portals.orange, 7, 4);    // linke Wand, y = 5
    spawn('cube', 4.5, 3.5);     // fällt gleich ins blaue Portal
    spawn('cube', -11, 0.4); spawn('cube', -11, 1.2);
    spawn('sphere', 10, 4.5); spawn('sphere', 0, 0.45);
  }

  // ---------------- Teleport
  const open = new Map<number, Seg[]>();
  const side = new WeakMap<Thing, number[]>();
  const events = new RAPIER.EventQueue(true); // Rapier ruft Hooks nur mit Event-Queue auf
  const hooks: RAPIER.PhysicsHooks = {
    // Läuft mitten im Physikschritt: nur nachschlagen, nichts von Rapier abfragen.
    filterContactPair: (c1, c2) => {
      const o = open.get(c1) ?? open.get(c2), s = segOf.get(c1) ?? segOf.get(c2);
      return o && s && o.includes(s) ? null : RAPIER.SolverFlags.COMPUTE_IMPULSE;
    },
    filterIntersectionPair: () => true,
  };

  /** Vor jedem Schritt: welche Objekte stecken in welchem Portal-Tunnel (Wand dahinter aus)? */
  function beforeStep() {
    open.clear();
    if (!live()) return;
    for (const [h, t] of byCollider) {
      if (!t.dynamic) continue;
      const p = t.body.translation();
      const segs = pair.filter((pt) => { const l = pt.local(p.x, p.y); return l.z < REACH && l.z > -BEHIND && Math.abs(l.x) < HL; })
        .map((pt) => pt.seg!);
      if (segs.length) open.set(h, segs);
    }
  }

  /** Nach jedem Schritt: Zentrum von vorn durch die Öffnung → hinüber. Endgeschwindigkeit begrenzen. */
  function afterStep() {
    for (const t of [...things]) {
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

  /** Position und Geschwindigkeit durch die Portal-Transformation, Drehwinkel um deren Winkel. */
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

  // ---------------- Werkzeuge (Koordinaten in Metern, Ebene z = 0)
  /** Nächster Wandabschnitt, vor dessen Vorderseite der Punkt liegt. */
  function nearestSeg(p: THREE.Vector2) {
    let best: { seg: Seg; s: number; d: number } | null = null;
    for (const seg of SEGS) {
      const s = Math.min(seg.len, Math.max(0, p.clone().sub(seg.a).dot(seg.t)));
      const q = seg.a.clone().addScaledVector(seg.t, s), off = p.clone().sub(q);
      if (off.dot(seg.n) < -0.05) continue;
      const d = off.length();
      if (!best || d < best.d) best = { seg, s, d };
    }
    return best && best.d < tol ? best : null;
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
    return Math.abs(l.x) < HL && Math.abs(l.z) < tol;
  });

  interface Held { thing: Thing; local: THREE.Vector2; target: THREE.Vector2; trail: { t: number; p: THREE.Vector2 }[] }
  let held: Held | null = null;
  let dragPortal: Portal2 | null = null;

  const swipe = (h: Held) => {
    const a = h.trail[0], z = h.trail[h.trail.length - 1];
    if (!a || !z || z.t - a.t <= 10 || performance.now() - z.t >= 80) return null;
    return z.p.clone().sub(a.p).divideScalar((z.t - a.t) / 1000).clampLength(0, MAX_THROW);
  };

  const tools = {
    /** true = Geste gehört dem Werkzeug (Objekt gegriffen oder Portal gezogen), sonst der Kamera. */
    down(p: THREE.Vector2, t: Thing | null): boolean {
      if (state.tool !== 'spawn' && state.tool !== 'delete') {
        const pt = portalAt(p);
        if (pt) { dragPortal = pt; return true; }
      }
      if (state.tool !== 'grab' || !t) return false;
      const b = t.body.translation();
      held = { thing: t, local: p.clone().sub(V2(b.x, b.y)).rotateAround(V2(), -t.body.rotation()), target: p, trail: [] };
      if (t.dynamic) t.body.setAngularDamping(5); // kein Kreiseln am Greifpunkt
      return true;
    },
    move(p: THREE.Vector2) {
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
    },
    up(moved: boolean, p: THREE.Vector2) {
      if (dragPortal) {
        // Portalwerkzeug: Tipp auf ein Portal setzt trotzdem (z. B. das andere Portal daneben).
        if (!moved && (state.tool === 'blue' || state.tool === 'orange')) placePortal(state.tool, p);
        dragPortal = null;
        return;
      }
      const h = held;
      held = null;
      if (!h) return;
      const b = h.thing.body;
      if (!h.thing.dynamic) { if (!moved) b.setNextKinematicRotation(b.rotation() + Math.PI / 4); return; }
      b.setAngularDamping(0.05);
      const v = swipe(h); // Loslassen = werfen mit der Wischgeschwindigkeit der letzten ~100 ms
      if (v) b.setLinvel({ x: v.x, y: v.y }, true);
    },
    /** Tipp ohne Bewegung. Rechtsklick = oranges Portal, Maus-Linksklick mit Greifen = blaues. */
    tap(p: THREE.Vector2, t: Thing | null, button: number, mouse: boolean): boolean {
      if (button === 2) { placePortal('orange', p); return true; }
      if (button !== 0) return false;
      if (state.tool === 'blue' || state.tool === 'orange') placePortal(state.tool, p);
      else if (state.tool === 'delete') { if (t) remove(t); else portalAt(p)?.remove(); }
      else if (state.tool === 'spawn') spawnAt(p);
      else if (mouse) placePortal('blue', p);
      else return false; // Touch-Tipp mit Greifen ins Leere: der Kamera überlassen
      return true;
    },
  };

  function spawnAt(p: THREE.Vector2) {
    const k = state.spawnKind;
    if (k === 'cube' || k === 'sphere') { spawn(k, p.x, p.y); return; }
    // Bauteile auf die Fläche darunter stellen
    const hit = world.castRay(new RAPIER.Ray({ x: p.x, y: p.y }, { x: 0, y: -1 }), 30, true);
    spawn(k, p.x, hit ? p.y - hit.timeOfImpact : p.y);
  }

  /** Greiffeder vor jedem Physikschritt: kritisch gedämpft, gleicht die Schwerkraft aus. */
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

  // ---------------- Flugbahn-Vorschau (gestrichelt, durch Portale, endet am ersten Treffer)
  const trajGeo = new THREE.BufferGeometry();
  trajGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3));
  // Strichlänge fortlaufend über alle Stücke, sonst beginnt jedes kurze Stück mit einem Strich.
  trajGeo.setAttribute('lineDistance', new THREE.BufferAttribute(new Float32Array(600), 1));
  const traj = new THREE.LineSegments(trajGeo, new THREE.LineDashedMaterial({ color: 0x1b2030, dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.75 }));
  traj.frustumCulled = false;
  scene.add(traj);
  function showTrajectory() {
    const h = held;
    traj.visible = !!h?.thing.dynamic;
    if (!h || !traj.visible) return;
    const tr = h.thing.body.translation(), lv = h.thing.body.linvel(), sv = swipe(h);
    const p = new THREE.Vector3(tr.x, tr.y, 0), v = new THREE.Vector3(sv ? sv.x : lv.x, sv ? sv.y : lv.y, 0);
    const pos = trajGeo.attributes.position as THREE.BufferAttribute, dist = trajGeo.attributes.lineDistance as THREE.BufferAttribute;
    const dt = 1 / 60, zf = 0.45; // knapp vor den Objekten, hinter den Wandfronten
    let n = 0, jumps = 0, D = 0;
    const line = (a: THREE.Vector3, b: THREE.Vector3) => {
      dist.setX(n, D); pos.setXYZ(n++, a.x, a.y, zf);
      D += a.distanceTo(b);
      dist.setX(n, D); pos.setXYZ(n++, b.x, b.y, zf);
    };
    for (let i = 0; i < 240 && n < 598; i++) {
      v.y -= gravityNow() * dt;
      const q = p.clone().addScaledVector(v, dt);
      const from = live() && jumps < 3 ? pair.find((pt) => {
        const a = pt.local(p.x, p.y), b = pt.local(q.x, q.y);
        return a.z > 0 && b.z <= 0 && Math.abs(a.x + (b.x - a.x) * (a.z / (a.z - b.z))) < HL;
      }) : undefined;
      if (from) {
        const M = portalTransform(from.frame, other(from).frame);
        line(p, q);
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

  // ---------------- pro Bild
  let g = gravityNow();
  function update(dt: number, time: number, view: View) {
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
    pair.forEach((pt) => pt.update(dt, time, view));
  }

  populate();
  return {
    loop, tools, portals,
    things: things as readonly Thing[],
    update,
    setTolerance(m: number) { tol = m; },
    /** Objekt zu einem getroffenen Mesh. */
    thingOf: (o: THREE.Object3D | undefined) => (o?.userData.thing as Thing | undefined) ?? null,
    meshes: () => things.map((t) => t.mesh),
    vectors: () => things.filter((t) => t.dynamic).map((t) => ({ pos: t.mesh.position, vel: t.body.linvel() })),
    reset() { [...things].forEach(remove); pair.forEach((pt) => pt.remove()); populate(); },
  };
}
