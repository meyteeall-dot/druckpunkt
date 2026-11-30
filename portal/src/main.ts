import './ui/glass.css';
import * as THREE from 'three';
import { createRenderer } from './world3d/renderer';
import { buildRoom, ROOM } from './world3d/room';
import { BirdCamera } from './world3d/camera';
import { bindInput } from './world3d/input';
import { createPhysics } from './world3d/physics';
import { Things, MAX_THINGS } from './world3d/objects';
import { Tools } from './world3d/tools';
import { Portal, fitPortal, surfaceAt } from './world3d/portal';
import { PortalRenderer } from './world3d/portalRender';
import { Teleporter } from './world3d/teleport';
import { Trajectory } from './world3d/trajectory';
import { FixedLoop } from './core/loop';
import { bindToolbar } from './ui/toolbar';
import { bindSheet } from './ui/sheet';
import { QualityControl, LEVELS } from './world3d/quality';
import { Debug } from './world3d/debug';
import { gravityNow, state } from './core/state';
import { toast } from './ui/toast';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const { renderer, scene, sun } = createRenderer(canvas);
const room = buildRoom(scene);
const cam = new BirdCamera({ x: ROOM.w / 2, z: ROOM.d / 2 });
const { world, surfacesOf } = await createPhysics(room);
const things = new Things(scene, world);
const portals = { blue: new Portal('blue', scene), orange: new Portal('orange', scene) };
const portalRenderer = new PortalRenderer(renderer, scene, [portals.blue, portals.orange], room.snap);
const tools = new Tools(cam, things, room.surfaces, portals);
const teleporter = new Teleporter(things, [portals.blue, portals.orange], surfacesOf, world, scene, (t) => tools.drop(t));
const trajectory = new Trajectory(scene, world, [portals.blue, portals.orange]);
const loop = new FixedLoop();
const debug = new Debug(scene);
bindInput(canvas, cam, tools);
bindToolbar();

// ---- Qualitätsstufen ----
const qualityNote = document.getElementById('quality-note')!;
const quality = new QualityControl(applyQuality);
function applyQuality() {
  const q = LEVELS[quality.level];
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatio));
  portalRenderer.scale = q.rtScale;
  portalRenderer.depth = Math.min(state.depth, q.maxDepth);
  sun.castShadow = q.shadows; // ändert die Lichtzahl → three.js kompiliert Shader selbst neu
  if (sun.shadow.mapSize.x !== q.shadowSize) {
    sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  const capped = state.depth > q.maxDepth ? ` · Rekursion auf ${q.maxDepth} begrenzt` : '';
  qualityNote.textContent = (state.quality === 'auto' ? `Automatisch: ${q.label}` : `Aktiv: ${q.label}`) + capped;
  if (canvas.width) resize();
}

// ---- Einstellungs-Sheet → Physik/Grafik ----
function applyPhysics() {
  world.gravity = { x: 0, y: -gravityNow(), z: 0 };
  things.list.forEach((t) => t.body.wakeUp()); // schlafende Körper bemerken die neue Schwerkraft sonst nicht
  loop.timeScale = state.timeScale;
}
bindSheet((key) => {
  if (key === 'mode') void setMode(state.mode);
  else if (key === 'quality') quality.set(state.quality);
  else if (key === 'depth') applyQuality();
  else applyPhysics();
});

/** Startaufstellung: Portalpaar Boden/Wand und ein paar Objekte, damit die Szene nicht leer beginnt. */
function populate() {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const put = (p: Portal, other: Portal, at: THREE.Vector3, n: THREE.Vector3, up: THREE.Vector3) => {
    const s = surfaceAt(room.surfaces, at, n);
    const fit = s && fitPortal(s, at, up, other, room.surfaces);
    if (s && fit) p.place(s, fit.u, fit.v, fit.roll);
  };
  put(portals.blue, portals.orange, V(-1, 0, -2), V(0, 1, 0), V(-1, 0, -1).normalize());
  put(portals.orange, portals.blue, V(-7, 1.2, -ROOM.d / 2), V(0, 0, 1), V(0, 1, 0));
  [V(-3, 0.4, 2), V(-2, 0.4, 3.2), V(-2.5, 1.2, 2.5), V(6, 2, -6)].forEach((p) => things.spawn('cube', p));
  [V(0, 0.45, -2), V(1.5, 0.45, 4)].forEach((p) => things.spawn('sphere', p));
}
populate();

// ---- Kopfleiste: Pause, Reset, isometrisch ----
const pauseBtn = document.getElementById('btn-pause')!;
const isoBtn = document.getElementById('btn-iso')!;
/** Pause/Reset wirken auf den gerade aktiven Modus. */
const activeLoop = () => (state.mode === '2d' && mode2d ? mode2d.loop : loop);
const showPause = () => {
  const paused = activeLoop().paused;
  pauseBtn.setAttribute('aria-pressed', String(paused));
  pauseBtn.setAttribute('aria-label', paused ? 'Fortsetzen' : 'Pause');
};
const togglePause = () => { activeLoop().paused = !activeLoop().paused; showPause(); };
const reset = () => {
  if (state.mode === '2d' && mode2d) { mode2d.reset(); toast('Szene zurückgesetzt'); return; }
  cam.follow(null); cam.unpeek(); things.clear();
  portals.blue.remove(); portals.orange.remove();
  populate(); toast('Szene zurückgesetzt');
};
const toggleIso = () => { cam.iso = !cam.iso; isoBtn.setAttribute('aria-pressed', String(cam.iso)); };
pauseBtn.addEventListener('click', togglePause);
document.getElementById('btn-reset')!.addEventListener('click', reset);
isoBtn.addEventListener('click', toggleIso);
addEventListener('keydown', (e) => {
  if (e.repeat || e.target instanceof HTMLInputElement) return;
  if (e.key === ' ') { e.preventDefault(); togglePause(); }
  else if (e.key === 'r' || e.key === 'R') reset();
  else if ((e.key === 'o' || e.key === 'O') && state.mode === '3d') toggleIso();
  else if (e.key === 'Escape') { cam.follow(null); cam.unpeek(); }
});

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  cam.resize(w, h);
  portalRenderer.resize();
}
addEventListener('resize', resize);
quality.set(state.quality);

let last = performance.now();
let fps = 60; // geglättet, nur für das Overlay
function frame3d(now: number) {
  const dt = Math.min((now - last) / 1000, 0.1); // nach Tab-Wechsel keine Riesensprünge
  last = now;
  loop.advance(dt, (h) => {
    tools.beforeStep(h);
    teleporter.beforeStep();
    world.timestep = h;
    world.step(teleporter.events, teleporter.hooks);
    teleporter.afterStep();
  });
  things.sync();
  teleporter.syncClones();
  const thrown = tools.heldThrow();
  if (thrown) trajectory.show(thrown.pos, thrown.vel, thrown.body); else trajectory.hide();
  const lowered = quality.tick(dt, state.quality === 'auto');
  if (lowered) toast(`Grafik automatisch auf ${LEVELS[lowered].label} gesenkt`);
  cam.update(dt);
  const time = now / 1000;
  portals.blue.update(dt, time);
  portals.orange.update(dt, time);
  debug.vectors(state.vectors ? things.list : null);
  renderer.shadowMap.needsUpdate = true;     // einmal pro Bild, gilt für alle Ansichten
  portalRenderer.render(cam.camera);         // Durchsichten zuerst (setzt die Wandausblendung je Ansicht)
  room.update(cam.camera.position, dt);      // dann Ausblendung für die Hauptkamera wiederherstellen
  renderer.render(scene, cam.camera);

  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  debug.text(state.hud ? [
    ['FPS', fps.toFixed(0)],
    ['Qualität', LEVELS[quality.level].label + (state.quality === 'auto' ? ' (Auto)' : '')],
    ['Portale', `${portalRenderer.stats.renders} Renderings/Bild`],
    ['Rekursion', `${portalRenderer.stats.deepest} von ${portalRenderer.depth}`],
    ['Objekte', `${things.list.length} / ${MAX_THINGS}`],
    ['Zeit', loop.paused ? 'Pause' : `${state.timeScale.toLocaleString('de-DE', { minimumFractionDigits: 2 })}×`],
  ] : null);
}
renderer.setAnimationLoop(frame3d);

// ---- 2D-Modus: erst beim ersten Umschalten laden (eigene Rapier2D-Instanz, eigenes Canvas) ----
let mode2d: Awaited<ReturnType<typeof import('./world2d/mode2d').createMode2D>> | null = null;
let fps2d = 60;
async function setMode(m: '3d' | '2d') {
  document.body.dataset.mode = m;
  if (m === '2d') {
    if (!mode2d) {
      toast('2D-Modus wird geladen …');
      const { createMode2D } = await import('./world2d/mode2d');
      mode2d = await createMode2D((dt, objects, paused) => {
        fps2d += (1 / Math.max(dt, 1e-3) - fps2d) * 0.05;
        debug.text(state.hud ? [['FPS', fps2d.toFixed(0)], ['Modus', '2D'], ['Objekte', `${objects} / ${MAX_THINGS}`],
          ['Zeit', paused ? 'Pause' : `${state.timeScale.toLocaleString('de-DE', { minimumFractionDigits: 2 })}×`]] : null);
      });
    }
    if (state.mode !== '2d') return; // während des Ladens zurückgeschaltet
    renderer.setAnimationLoop(null);
    canvas.hidden = true;
    debug.vectors(null);
    mode2d.start();
  } else {
    mode2d?.stop();
    canvas.hidden = false;
    last = performance.now();
    resize();
    renderer.setAnimationLoop(frame3d);
  }
  showPause();
}


// Nur im Dev-Server: Zugriff für Konsole und automatische Tests.
if (import.meta.env.DEV) Object.assign(window, { lab: { things, portals, world, cam, loop } });
