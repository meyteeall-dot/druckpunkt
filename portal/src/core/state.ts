/** Gemeinsamer Zustand: Werkzeugleiste und Einstellungs-Sheet schreiben, Werkzeuge und Hauptschleife lesen. */
export type Tool = 'blue' | 'orange' | 'grab' | 'spawn' | 'delete';
export type Kind = 'cube' | 'sphere' | 'ramp' | 'slope' | 'block';
export type Quality = 'auto' | 'low' | 'mid' | 'high';

export const state = {
  tool: 'grab' as Tool,
  spawnKind: 'cube' as Kind,
  /** Portal-Tipp senkrecht nach oben an die Decke projizieren (die Decke ist von oben ausgeblendet). */
  ceiling: false,
  mode: '3d' as '3d' | '2d',
  // ---- Physik ----
  gravityOn: true,
  gravity: 9.81,     // m/s²
  timeScale: 1,      // 1 = Echtzeit, < 1 = Zeitlupe
  // ---- Portale & Grafik ----
  depth: 3,          // gewünschte Rekursionstiefe (die Qualitätsstufe kann sie begrenzen)
  quality: 'auto' as Quality,
  // ---- Debug ----
  hud: false,        // Overlay: FPS, Portal-Renderings, Rekursion
  vectors: false,    // Geschwindigkeitsvektoren
};

export const gravityNow = () => (state.gravityOn ? state.gravity : 0);
