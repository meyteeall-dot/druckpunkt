import * as THREE from 'three';
import { portalRotation, portalTransform } from '../core/portalMath';
import { RAPIER } from './physics';
import { PORTAL, type Portal } from './portal';

const DT = 1 / 60;
const MAX_STEPS = 240;   // 4 s Vorschau
const MAX_PIECES = 4;    // höchstens 3 Portaldurchgänge darstellen

/**
 * Gestrichelte Flugbahn-Vorschau: Wurfparabel schrittweise integrieren; kreuzt ein Abschnitt eine
 * Portalöffnung, wird Punkt + Geschwindigkeit hindurchgerechnet und ein neues Linienstück begonnen.
 * Treffer auf Physik-Geometrie (Rapier-Raycast) beendet die Bahn mit einer Landemarke.
 */
export class Trajectory {
  private pieces: THREE.Line<THREE.BufferGeometry, THREE.LineDashedMaterial>[] = [];
  private marker: THREE.Mesh;

  constructor(scene: THREE.Scene, private world: RAPIER.World, private portals: [Portal, Portal]) {
    const mat = new THREE.LineDashedMaterial({ color: 0x1b2030, dashSize: 0.22, gapSize: 0.16, transparent: true, opacity: 0.7 });
    for (let i = 0; i < MAX_PIECES; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((MAX_STEPS + 1) * 3), 3));
      const line = new THREE.Line(g, mat);
      line.frustumCulled = false;
      line.visible = false;
      scene.add(line);
      this.pieces.push(line);
    }
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 40),
      new THREE.MeshBasicMaterial({ color: 0x1b2030, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
    this.marker.visible = false;
    scene.add(this.marker);
  }

  hide() {
    this.pieces.forEach((l) => (l.visible = false));
    this.marker.visible = false;
  }

  /** Bahn ab `from` mit Startgeschwindigkeit `vel`; `exclude` = der geworfene Körper selbst. */
  show(from: THREE.Vector3, vel: THREE.Vector3, exclude: RAPIER.RigidBody) {
    this.hide();
    const gv = this.world.gravity, g = new THREE.Vector3(gv.x, gv.y, gv.z);
    const p = from.clone(), v = vel.clone(), next = new THREE.Vector3(), seg = new THREE.Vector3();
    const [a, b] = this.portals, live = a.placed && b.placed;
    let piece = 0, n = 0;
    const push = (q: THREE.Vector3) => { this.pieces[piece].geometry.attributes.position.setXYZ(n++, q.x, q.y, q.z); };
    const finish = () => {
      const line = this.pieces[piece];
      line.geometry.setDrawRange(0, n);
      line.geometry.attributes.position.needsUpdate = true;
      line.computeLineDistances();
      line.visible = n > 1;
    };
    push(p);

    for (let i = 0; i < MAX_STEPS; i++) {
      v.addScaledVector(g, DT);
      next.copy(p).addScaledVector(v, DT);
      seg.subVectors(next, p);

      // Portal zuerst prüfen: die Öffnung liegt wenige mm vor der Wand, die sonst getroffen würde.
      const cross = live ? this.portalCrossing(p, next) : null;
      if (cross && piece < MAX_PIECES - 1) {
        push(cross.point);
        finish();
        const M = portalTransform(cross.from.group.matrixWorld, cross.to.group.matrixWorld);
        p.copy(cross.point).applyMatrix4(M);
        v.applyQuaternion(portalRotation(M));
        piece++; n = 0;
        push(p);
        continue;
      }
      const hit = this.world.castRayAndGetNormal(new RAPIER.Ray(p, seg), 1, true, undefined, undefined, undefined, exclude);
      if (hit) {
        const q = p.clone().addScaledVector(seg, hit.timeOfImpact);
        push(q);
        const nrm = new THREE.Vector3(hit.normal.x, hit.normal.y, hit.normal.z);
        this.marker.position.copy(q).addScaledVector(nrm, 0.02);
        this.marker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm);
        this.marker.visible = true;
        break;
      }
      p.copy(next);
      push(p);
    }
    finish();
  }

  /** Kreuzt der Abschnitt p→q eine Portalebene von vorn innerhalb der Öffnung? */
  private portalCrossing(p: THREE.Vector3, q: THREE.Vector3) {
    for (const from of this.portals) {
      const lp = from.group.worldToLocal(p.clone()), lq = from.group.worldToLocal(q.clone());
      if (lp.z > 0 && lq.z <= 0) {
        const f = lp.z / (lp.z - lq.z), c = lp.lerp(lq, f);
        if ((c.x / PORTAL.hw) ** 2 + (c.y / PORTAL.hh) ** 2 < 1) {
          return { point: p.clone().lerp(q, f), from, to: from === this.portals[0] ? this.portals[1] : this.portals[0] };
        }
      }
    }
    return null;
  }
}
