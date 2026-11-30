/** Gemeinsamer Zustand: Werkzeugleiste und Einstellungs-Sheet schreiben, Simulation und Hauptschleife lesen. */
export type Tool = 'blue' | 'orange' | 'grab' | 'spawn' | 'delete';
export type Kind = 'cube' | 'sphere' | 'ramp' | 'slope' | 'block';
export type Quality = 'auto' | 'low' | 'mid' | 'high';
export type View = '2d' | '2.5d';

export const state = {
  tool: 'grab' as Tool,
  spawnKind: 'cube' as Kind,
  /** Darstellung derselben 2D-Simulation: flach (orthografisch) oder 2,5D (Tiefe, Licht, Perspektive). */
  view: '2d' as View,
  // ---- Physik ----
  gravityOn: true,
  gravity: 9.81,     // m/s²
  timeScale: 1,      // 1 = Echtzeit, < 1 = Zeitlupe
  // ---- Portale & Grafik ----
  depth: 3,          // Rekursionstiefe der Durchsicht in 2,5D (die Qualitätsstufe kann sie begrenzen)
  quality: 'auto' as Quality,
  // ---- Debug ----
  hud: false,        // Overlay: FPS, Portal-Renderings, Rekursion
  vectors: false,    // Geschwindigkeitsvektoren
};

export const gravityNow = () => (state.gravityOn ? state.gravity : 0);
