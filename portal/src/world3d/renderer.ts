import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** WebGL-Renderer, Licht und weiches Studio-Environment für den hellen Testraum. */
export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  // Neutral-Tonemapping hält Weiß weiß (ACES würde es gelblich/grau ziehen).
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Schatten nur einmal pro Bild berechnen, nicht für jede Portalansicht (main setzt needsUpdate).
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdde2ea);

  // Das Environment liefert weiche, gleichmäßige Aufhellung: der "Ambient-Occlusion-Look" der Paneele.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  pmrem.dispose();

  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.set(10, 15, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera;
  s.left = s.bottom = -16; s.right = s.top = 16; s.near = 1; s.far = 50;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xb9c1cf, 0.35));

  return { renderer, scene, sun };
}
