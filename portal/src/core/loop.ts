/**
 * Feste Physik-Schrittweite, unabhängig von der Bildrate.
 * 1/120 s: auf 60-Hz-Geräten 2 Schritte pro Bild, auf 120-Hz-iPads 1 – kein Ruckeln ohne Interpolation.
 * Zeitlupe verkleinert den einzelnen Schritt statt Schritte auszulassen, damit sie flüssig bleibt.
 */
export class FixedLoop {
  static readonly STEP = 1 / 120;
  timeScale = 1;
  paused = false;
  private acc = 0;

  advance(dt: number, step: (h: number) => void) {
    if (this.paused) return;
    this.acc += dt;
    let n = 0;
    while (this.acc >= FixedLoop.STEP && n < 8) {
      step(FixedLoop.STEP * this.timeScale);
      this.acc -= FixedLoop.STEP;
      n++;
    }
    if (n === 8) this.acc = 0; // zu langsames Gerät: lieber Zeit verlieren als Spirale des Todes
  }
}
