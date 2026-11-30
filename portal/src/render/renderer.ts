import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** WebGL-Renderer, Licht und weiches Studio-Environment für den hellen Seitenraum (2D und 2,5D). */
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
  scene.environmentIntensity = 0.45;
  pmrem.dispose();

  // Von vorn oben rechts: Vorderseiten hell (flaches 2D bleibt ruhig), Schatten fallen auf Rückwand und Boden.
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(8, 20, 14);
  sun.target.position.set(0, 7, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera;
  s.left = s.bottom = -19; s.right = s.top = 19; s.near = 1; s.far = 60;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xffffff, 0xb9c1cf, 0.4));

  return { renderer, scene, sun };
}
