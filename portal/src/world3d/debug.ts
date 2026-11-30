import * as THREE from 'three';
import type { Thing } from './objects';

/** Debug-Overlay (Textzeilen) und Geschwindigkeitsvektoren als Pfeile. */
export class Debug {
  private el = document.getElementById('hud')!;
  private arrows: THREE.ArrowHelper[] = [];
  private dir = new THREE.Vector3();

  constructor(private scene: THREE.Scene) {}

  /** Overlay zeigen (lines) oder verbergen (null). */
  text(lines: [string, string][] | null) {
    this.el.hidden = !lines;
    if (lines) this.el.textContent = lines.map(([k, v]) => `${k.padEnd(10)} ${v}`).join('\n');
  }

  /** Pfeil je dynamischem Objekt: Richtung = Geschwindigkeit, Länge = 0,15 s Flugweg. */
  vectors(things: Thing[] | null) {
    let n = 0;
    for (const t of things ?? []) {
      if (!t.dynamic) continue;
      const v = t.body.linvel(), speed = Math.hypot(v.x, v.y, v.z);
      if (speed < 0.05) continue;
      const a = this.arrows[n] ?? this.make();
      a.position.copy(t.mesh.position);
      a.setDirection(this.dir.set(v.x / speed, v.y / speed, v.z / speed));
      a.setLength(Math.min(6, Math.max(0.3, speed * 0.15)), 0.22, 0.13);
      a.visible = true;
      n++;
    }
    for (let i = n; i < this.arrows.length; i++) this.arrows[i].visible = false;
  }

  private make() {
    const a = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1, 0x1b2030, 0.22, 0.13);
    (a.line.material as THREE.Material).depthTest = false; // auch durch Objekte hindurch lesbar
    (a.cone.material as THREE.Material).depthTest = false;
    a.renderOrder = 10;
    this.scene.add(a);
    this.arrows.push(a);
    return a;
  }
}
