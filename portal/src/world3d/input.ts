import type { BirdCamera } from './camera';
import type { Tools } from './tools';

const TAP_SLOP = 6; // px Bewegung, ab der aus einem Tipp ein Ziehen wird

/**
 * Eingabe-Weiche für Maus und Touch (Pointer Events).
 * Zuerst darf das Werkzeug die Geste übernehmen (z. B. Objekt greifen), sonst steuert sie die Kamera.
 * PC:    Links = Werkzeug bzw. Orbit, Rechts-/Mittel-Drag = Orbit, Shift-Drag = Pan, Rad = Zoom.
 * Touch: 1 Finger = Werkzeug bzw. Orbit, 2 Finger = Pan + Pinch-Zoom + Drehen.
 */
export function bindInput(el: HTMLElement, cam: BirdCamera, tools: Tools) {
  const pts = new Map<number, { x: number; y: number }>();
  let first = { id: -1, x: 0, y: 0, button: 0 };
  let moved = false, pan = false, toolOwns = false;
  let prev: { cx: number; cy: number; d: number; a: number } | null = null;

  const pair = () => {
    const [p, q] = [...pts.values()];
    return { cx: (p.x + q.x) / 2, cy: (p.y + q.y) / 2, d: Math.hypot(q.x - p.x, q.y - p.y), a: Math.atan2(q.y - p.y, q.x - p.x) };
  };

  el.addEventListener('contextmenu', (e) => e.preventDefault());

  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      first = { id: e.pointerId, x: e.clientX, y: e.clientY, button: e.button };
      moved = false;
      pan = e.shiftKey;
      toolOwns = e.button === 0 && !e.shiftKey && tools.down(e.clientX, e.clientY);
    } else {
      moved = true; // zweiter Finger: kein Tipp mehr
      prev = pts.size === 2 ? pair() : null;
    }
  });

  el.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (!moved && Math.hypot(e.clientX - first.x, e.clientY - first.y) > TAP_SLOP) moved = true;

    if (toolOwns) {
      if (e.pointerId === first.id) tools.move(e.clientX, e.clientY);
      return;
    }
    if (pts.size >= 2) {
      if (!prev) return;
      const now = pair();
      cam.pan(now.cx - prev.cx, now.cy - prev.cy);
      if (now.d > 0 && prev.d > 0) cam.zoom(prev.d / now.d);
      let da = now.a - prev.a;
      if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
      cam.rotate(da);
      prev = now;
    } else if (pan || e.shiftKey) {
      cam.pan(dx, dy);
    } else {
      cam.orbit(dx, dy);
    }
  });

  const up = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId)) return;
    if (toolOwns) {
      if (e.pointerId === first.id) { tools.up(moved); toolOwns = false; }
    } else if (pts.size === 0 && !moved && e.type === 'pointerup') {
      tools.tap(e.clientX, e.clientY, first.button, e.pointerType === 'mouse');
    }
    // Wechsel 2 → 1 Finger: Referenz neu setzen, sonst springt die Kamera.
    prev = pts.size === 2 ? pair() : null;
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);

  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (toolOwns && tools.wheel(e.deltaY)) return;
    // Trackpad-Pinch kommt als wheel + ctrlKey mit kleinen Deltas → stärker gewichten.
    cam.zoom(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)));
  }, { passive: false });

  // iOS Safari: Seitenzoom per Geste unterbinden, die Szene zoomt selbst.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}
