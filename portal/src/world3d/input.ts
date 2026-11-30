import type { BirdCamera } from './camera';

/**
 * Kamera-Gesten für Maus und Touch über Pointer Events.
 * PC:    Links-/Rechts-/Mittel-Drag = Orbit, Shift-Drag = Pan, Mausrad = Zoom.
 * Touch: 1 Finger = Orbit, 2 Finger = Pan + Pinch-Zoom + Drehen.
 * Werkzeuge (Portal setzen, Greifen …) hängen sich in Meilenstein 2/3 davor.
 */
export function bindCameraInput(el: HTMLElement, cam: BirdCamera) {
  const pts = new Map<number, { x: number; y: number }>();
  let pan = false;
  // Vorheriger Zustand der Zwei-Finger-Geste.
  let prev: { cx: number; cy: number; d: number; a: number } | null = null;

  const pair = () => {
    const [p, q] = [...pts.values()];
    return { cx: (p.x + q.x) / 2, cy: (p.y + q.y) / 2, d: Math.hypot(q.x - p.x, q.y - p.y), a: Math.atan2(q.y - p.y, q.x - p.x) };
  };

  el.addEventListener('contextmenu', (e) => e.preventDefault());

  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pan = e.shiftKey;
    prev = pts.size === 2 ? pair() : null;
  });

  el.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;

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
    pts.delete(e.pointerId);
    // Wechsel 2 → 1 Finger: Referenz neu setzen, sonst springt die Kamera.
    prev = pts.size === 2 ? pair() : null;
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);

  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    // Trackpad-Pinch kommt als wheel + ctrlKey mit kleinen Deltas → stärker gewichten.
    cam.zoom(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)));
  }, { passive: false });

  // iOS Safari: Seitenzoom per Geste unterbinden, die Szene zoomt selbst.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}
