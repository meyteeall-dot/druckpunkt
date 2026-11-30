import './ui/glass.css';
import { createRenderer } from './render/renderer';
import { PortalRenderer } from './render/portalRender';
import { QualityControl, LEVELS } from './render/quality';
import { Debug } from './render/debug';
import { drawLevel } from './world/level';
import { ViewCamera } from './world/camera';
import { createSim, MAX_THINGS } from './world/sim';
import { bindInput } from './world/input';
import { bindToolbar } from './ui/toolbar';
import { bindSheet } from './ui/sheet';
import { toast } from './ui/toast';
import { state } from './core/state';

// ---- Start: Ladebildschirm, Fehler vor dem ersten Bild verständlich anzeigen ----
const splash = document.getElementById('splash')!;
let ready = false;
const fail = () => {
  if (ready) return;
  document.getElementById('splash-text')!.textContent =
    'Start fehlgeschlagen. Das Portal-Labor braucht WebGL und WebAssembly – bitte einen aktuellen Browser verwenden.';
};
addEventListener('error', fail);
addEventListener('unhandledrejection', fail);

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const { renderer, scene, sun } = createRenderer(canvas);
drawLevel(scene);
const sim = await createSim(scene);
const cam = new ViewCamera();
const portalRenderer = new PortalRenderer(renderer, scene, [sim.portals.blue.view, sim.portals.orange.view]);
const debug = new Debug(scene);
bindInput(canvas, cam, sim);
bindToolbar();

// ---- Qualitätsstufen (Auflösung, Portaltexturen, Rekursion, Schatten) ----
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
  resize();
}

// ---- Ansicht 2D ↔ 2,5D ----
const viewBtn = document.getElementById('btn-view')!;
function applyView() {
  cam.view = state.view;
  viewBtn.setAttribute('aria-pressed', String(state.view === '2.5d'));
}

const sheet = bindSheet((key) => {
  if (key === 'view') applyView();
  else if (key === 'quality') quality.set(state.quality);
  else if (key === 'depth') applyQuality();
  // Schwerkraft und Zeitlupe liest die Simulation selbst aus `state`.
});

// ---- Kopfleiste: Pause, Reset, Ansicht ----
const pauseBtn = document.getElementById('btn-pause')!;
const togglePause = () => {
  sim.loop.paused = !sim.loop.paused;
  pauseBtn.setAttribute('aria-pressed', String(sim.loop.paused));
  pauseBtn.setAttribute('aria-label', sim.loop.paused ? 'Fortsetzen' : 'Pause');
};
const reset = () => { sim.reset(); toast('Szene zurückgesetzt'); };
const toggleView = () => { state.view = state.view === '2d' ? '2.5d' : '2d'; applyView(); sheet.render(); };
pauseBtn.addEventListener('click', togglePause);
document.getElementById('btn-reset')!.addEventListener('click', reset);
viewBtn.addEventListener('click', toggleView);
addEventListener('keydown', (e) => {
  if (e.repeat || e.target instanceof HTMLInputElement) return;
  if (e.key === ' ') { e.preventDefault(); togglePause(); }
  else if (e.key === 'r' || e.key === 'R') reset();
  else if (e.key === 'v' || e.key === 'V') toggleView();
});

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  cam.resize(innerWidth, innerHeight);
  portalRenderer.resize();
}
addEventListener('resize', resize);
quality.set(state.quality);
applyView();

// ---- Hauptschleife ----
let last = performance.now();
let fps = 60; // geglättet, nur für das Overlay
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.1); // nach Tab-Wechsel keine Riesensprünge
  last = now;
  sim.update(dt, now / 1000, state.view);
  cam.update(dt);
  const lowered = quality.tick(dt, state.quality === 'auto');
  if (lowered) toast(`Grafik automatisch auf ${LEVELS[lowered].label} gesenkt`);

  debug.vectors(state.vectors ? sim.vectors() : null);
  renderer.shadowMap.needsUpdate = true;               // einmal pro Bild, gilt für alle Ansichten
  const persp = cam.camera === cam.persp;
  if (persp) portalRenderer.render(cam.camera);        // Durchsicht nur in 2,5D (frontal sind die Ellipsen nur Striche)
  renderer.render(scene, cam.camera);

  if (!ready) { ready = true; splash.classList.add('done'); hintLandscape(); }

  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  debug.text(state.hud ? [
    ['FPS', fps.toFixed(0)],
    ['Ansicht', state.view === '2d' ? '2D' : '2,5D'],
    ['Qualität', LEVELS[quality.level].label + (state.quality === 'auto' ? ' (Auto)' : '')],
    ['Portale', persp ? `${portalRenderer.stats.renders} Renderings/Bild` : 'flach'],
    ['Rekursion', persp ? `${portalRenderer.stats.deepest} von ${portalRenderer.depth}` : '–'],
    ['Objekte', `${sim.things.length} / ${MAX_THINGS}`],
    ['Zeit', sim.loop.paused ? 'Pause' : `${state.timeScale.toLocaleString('de-DE', { minimumFractionDigits: 2 })}×`],
  ] : null);
});

/** Handy im Hochformat: der Raum ist breit, quer ist er deutlich größer. */
function hintLandscape() {
  if (matchMedia('(orientation: portrait) and (pointer: coarse)').matches) toast('Tipp: Im Querformat ist der Raum größer', 3500);
}

// Offline-Fähigkeit (PWA): nur im Build – der Dev-Server soll nie aus dem Cache kommen.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

// Nur im Dev-Server: Zugriff für Konsole und automatische Tests.
if (import.meta.env.DEV) Object.assign(window, { lab: { sim, cam } });
