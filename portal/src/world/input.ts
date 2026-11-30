import type { ViewCamera } from './camera';
import type { createSim } from './sim';

type Sim = Awaited<ReturnType<typeof createSim>>;
const TAP_SLOP = 6; // px Bewegung, ab der aus einem Tipp ein Ziehen wird

/**
 * Eingabe-Weiche für Maus und Touch (Pointer Events).
 * Zuerst darf das Werkzeug die Geste übernehmen (Objekt greifen, Portal ziehen), sonst die Kamera:
 * 1 Finger/Maus ziehen = Pan, 2 Finger = Pinch-Zoom + Pan, Rad/Trackpad = Zoom zum Zeiger.
 * Doppeltipp ins Leere = ganzen Raum zeigen.
 */
export function bindInput(el: HTMLElement, cam: ViewCamera, sim: Sim) {
  const pts = new Map<number, { x: number; y: number }>();
  let first = { id: -1, x: 0, y: 0, button: 0 }, moved = false, toolOwns = false, lastTap = 0;
  let pinch: { cx: number; cy: number; d: number } | null = null;

  const pinchState = () => {
    const [a, b] = [...pts.values()];
    return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y) };
  };
  const world = (x: number, y: number) => { sim.setTolerance(Math.max(0.6, 40 * cam.perPixel)); return cam.toWorld(x, y); };
  const thingAt = (x: number, y: number) => sim.thingOf(cam.raycaster(x, y).intersectObjects(sim.meshes(), true)[0]?.object);

  el.addEventListener('contextmenu', (e) => e.preventDefault());

  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      first = { id: e.pointerId, x: e.clientX, y: e.clientY, button: e.button };
      moved = false;
      const p = world(e.clientX, e.clientY);
      toolOwns = e.button === 0 && !!p && sim.tools.down(p, thingAt(e.clientX, e.clientY));
    } else {
      moved = true; // zweiter Finger: kein Tipp mehr
      pinch = pinchState();
    }
  });

  el.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (!moved && Math.hypot(e.clientX - first.x, e.clientY - first.y) > TAP_SLOP) moved = true;
    if (toolOwns) {
      const w = e.pointerId === first.id && world(e.clientX, e.clientY);
      if (w) sim.tools.move(w);
      return;
    }
    if (pts.size >= 2 && pinch) {
      const now = pinchState();
      cam.pan(now.cx - pinch.cx, now.cy - pinch.cy);
      if (now.d > 0 && pinch.d > 0) cam.zoomAt(pinch.d / now.d, now.cx, now.cy);
      pinch = now;
    } else {
      cam.pan(dx, dy);
    }
  });

  const up = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId)) return;
    const p = world(e.clientX, e.clientY);
    if (toolOwns) {
      if (e.pointerId === first.id) { if (p) sim.tools.up(moved, p); toolOwns = false; }
    } else if (pts.size === 0 && !moved && e.type === 'pointerup' && p) {
      const used = sim.tools.tap(p, thingAt(e.clientX, e.clientY), first.button, e.pointerType === 'mouse');
      if (!used && performance.now() - lastTap < 350) cam.fit(); // Doppeltipp ins Leere: ganzer Raum
      lastTap = performance.now();
    }
    pinch = pts.size === 2 ? pinchState() : null; // 2 → 1 Finger: Referenz neu, sonst springt die Kamera
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);

  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    // Trackpad-Pinch kommt als wheel + ctrlKey mit kleinen Deltas → stärker gewichten.
    cam.zoomAt(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)), e.clientX, e.clientY);
  }, { passive: false });

  // iOS Safari: Seitenzoom per Geste unterbinden, die Szene zoomt selbst.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}
