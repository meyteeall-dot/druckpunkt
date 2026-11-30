import './ui/glass.css';
import * as THREE from 'three';
import { createRenderer } from './world3d/renderer';
import { buildRoom, ROOM } from './world3d/room';
import { BirdCamera } from './world3d/camera';
import { bindInput } from './world3d/input';
import { createPhysics } from './world3d/physics';
import { Things } from './world3d/objects';
import { Tools } from './world3d/tools';
import { FixedLoop } from './core/loop';
import { bindToolbar } from './ui/toolbar';
import { toast } from './ui/toast';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const { renderer, scene } = createRenderer(canvas);
const room = buildRoom(scene);
const cam = new BirdCamera({ x: ROOM.w / 2, z: ROOM.d / 2 });
const world = await createPhysics(room);
const things = new Things(scene, world);
const tools = new Tools(cam, things, room.surfaces);
const loop = new FixedLoop();
bindInput(canvas, cam, tools);
bindToolbar();

/** Startaufstellung: ein paar Würfel und Kugeln, damit die Szene nicht leer beginnt. */
function populate() {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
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
const reset = () => { cam.follow(null); things.clear(); populate(); toast('Szene zurückgesetzt'); };
const toggleIso = () => { cam.iso = !cam.iso; isoBtn.setAttribute('aria-pressed', String(cam.iso)); };
pauseBtn.addEventListener('click', togglePause);
document.getElementById('btn-reset')!.addEventListener('click', reset);
isoBtn.addEventListener('click', toggleIso);
addEventListener('keydown', (e) => {
  if (e.repeat || e.target instanceof HTMLInputElement) return;
  if (e.key === ' ') { e.preventDefault(); togglePause(); }
  else if (e.key === 'r' || e.key === 'R') reset();
  else if (e.key === 'o' || e.key === 'O') toggleIso();
  else if (e.key === 'Escape') cam.follow(null);
});

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  cam.resize(w, h);
}
addEventListener('resize', resize);
resize();

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.1); // nach Tab-Wechsel keine Riesensprünge
  last = now;
  loop.advance(dt, (h) => {
    tools.beforeStep(h);
    world.timestep = h;
    world.step();
  });
  things.sync();
  cam.update(dt);
  room.update(cam.camera.position, dt);
  renderer.render(scene, cam.camera);
});
