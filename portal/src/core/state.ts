/** Gemeinsamer UI-Zustand: die Werkzeugleiste schreibt, die Werkzeuge lesen. */
export type Tool = 'blue' | 'orange' | 'grab' | 'spawn' | 'delete';
export type Kind = 'cube' | 'sphere' | 'ramp' | 'slope' | 'block';

export const state = {
  tool: 'grab' as Tool,
  spawnKind: 'cube' as Kind,
  /** Portal-Tipp senkrecht nach oben an die Decke projizieren (die Decke ist von oben ausgeblendet). */
  ceiling: false,
};
