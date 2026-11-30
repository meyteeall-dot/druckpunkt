import './ui/glass.css';
import { createRenderer } from './world3d/renderer';
import { buildRoom, ROOM } from './world3d/room';
import { BirdCamera } from './world3d/camera';
import { bindCameraInput } from './world3d/input';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const { renderer, scene } = createRenderer(canvas);
const room = buildRoom(scene);
const cam = new BirdCamera({ x: ROOM.w / 2, z: ROOM.d / 2 });
bindCameraInput(canvas, cam);

// Umschalter perspektivisch ↔ isometrisch (Button oder Taste O).
const isoBtn = document.getElementById('btn-iso')!;
const toggleIso = () => {
  cam.iso = !cam.iso;
  isoBtn.setAttribute('aria-pressed', String(cam.iso));
};
isoBtn.addEventListener('click', toggleIso);
addEventListener('keydown', (e) => { if (e.key === 'o' || e.key === 'O') toggleIso(); });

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
  cam.update(dt);
  room.update(cam.camera.position, dt);
  renderer.render(scene, cam.camera);
});
