import './ui/glass.css';
import * as THREE from 'three';
import { createRenderer } from './world3d/renderer';
import { buildRoom, ROOM } from './world3d/room';
import { BirdCamera } from './world3d/camera';
import { bindInput } from './world3d/input';
import { createPhysics } from './world3d/physics';
import { Things } from './world3d/objects';
import { Tools } from './world3d/tools';
import { Portal, fitPortal, surfaceAt } from './world3d/portal';
import { PortalRenderer } from './world3d/portalRender';
import { Teleporter } from './world3d/teleport';
import { Trajectory } from './world3d/trajectory';
import { FixedLoop } from './core/loop';
import { bindToolbar } from './ui/toolbar';
import { toast } from './ui/toast';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const { renderer, scene } = createRenderer(canvas);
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
bindInput(canvas, cam, tools);
bindToolbar();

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
const togglePause = () => {
  loop.paused = !loop.paused;
  pauseBtn.setAttribute('aria-pressed', String(loop.paused));
  pauseBtn.setAttribute('aria-label', loop.paused ? 'Fortsetzen' : 'Pause');
};
const reset = () => {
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
  else if (e.key === 'o' || e.key === 'O') toggleIso();
  else if (e.key === 'Escape') { cam.follow(null); cam.unpeek(); }
});

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  cam.resize(w, h);
  portalRenderer.resize();
}
addEventListener('resize', resize);
resize();

let last = performance.now();
renderer.setAnimationLoop((now) => {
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
  cam.update(dt);
  const time = now / 1000;
  portals.blue.update(dt, time);
  portals.orange.update(dt, time);
  renderer.shadowMap.needsUpdate = true;     // einmal pro Bild, gilt für alle Ansichten
  portalRenderer.render(cam.camera);         // Durchsichten zuerst (setzt die Wandausblendung je Ansicht)
  room.update(cam.camera.position, dt);      // dann Ausblendung für die Hauptkamera wiederherstellen
  renderer.render(scene, cam.camera);
});

// Nur im Dev-Server: Zugriff für Konsole und automatische Tests.
if (import.meta.env.DEV) Object.assign(window, { lab: { things, portals, world, cam, loop } });
