import type { Quality } from '../core/state';

/** Was jede Stufe kostet: Render-Auflösung, Portaltextur-Auflösung, max. Rekursion, Schatten. */
export const LEVELS = {
  low: { label: 'Niedrig', pixelRatio: 1, rtScale: 0.5, maxDepth: 1, shadows: false, shadowSize: 1024 },
  mid: { label: 'Mittel', pixelRatio: 1.5, rtScale: 0.7, maxDepth: 2, shadows: true, shadowSize: 1024 },
  high: { label: 'Hoch', pixelRatio: 2, rtScale: 1, maxDepth: 6, shadows: true, shadowSize: 2048 },
} as const;
export type Level = keyof typeof LEVELS;
const ORDER: Level[] = ['low', 'mid', 'high'];

const FPS_FLOOR = 45;   // darunter senkt Auto die Stufe
const WINDOW = 3;       // s Messfenster

/** Startstufe nach Gerät: Handys (kleiner Touchscreen) mittel, Tablets und PCs hoch. */
function deviceLevel(): Level {
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
  return phone ? 'mid' : 'high';
}

/**
 * Qualitätssteuerung. "Auto" startet mit der Gerätestufe und senkt sie, wenn die Bildrate
 * über ein Messfenster unter 45 FPS liegt (nur abwärts – kein Hin- und Herspringen).
 */
export class QualityControl {
  level: Level = deviceLevel();
  fps = 60;
  private frames = 0;
  private time = 0;

  constructor(private apply: () => void) {}

  set(q: Quality) {
    this.level = q === 'auto' ? deviceLevel() : q;
    this.frames = this.time = 0;
    this.apply();
  }

  /** Jedes Bild aufrufen. Liefert die neue Stufe, wenn Auto gerade gesenkt hat. */
  tick(dt: number, auto: boolean): Level | null {
    this.frames++;
    this.time += dt;
    if (this.time < WINDOW) return null;
    this.fps = this.frames / this.time;
    this.frames = this.time = 0;
    const i = ORDER.indexOf(this.level);
    if (!auto || this.fps >= FPS_FLOOR || i === 0) return null;
    this.level = ORDER[i - 1];
    this.apply();
    return this.level;
  }
}
