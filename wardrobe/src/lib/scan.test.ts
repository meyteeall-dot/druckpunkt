import { describe, expect, it } from 'vitest'
import { AWAY_NEEDED, frameDiff, initialScan, stepScan, STABLE_NEEDED } from './scan'

const run = (s: ReturnType<typeof initialScan>, n: number, i: Parameters<typeof stepScan>[1]) => { let caps = 0; for (let k = 0; k < n; k++) { const r = stepScan(s, i); s = r.state; caps += +r.capture } return { s, caps } }
const still = { diff: 1, coverage: 0.4, since: 99 }

describe('scan', () => {
  it('frameDiff', () => { const a = new Uint8ClampedArray([0, 0, 0, 255, 100, 100, 100, 255]); expect(frameDiff(a, a)).toBe(0); expect(frameDiff(a, new Uint8ClampedArray([10, 10, 10, 255, 100, 100, 100, 255]))).toBeCloseTo(5, 5) })
  it('löst genau einmal aus, wenn das Bild ruhig ist und ein Motiv da ist', () => { expect(run(initialScan(), STABLE_NEEDED + 20, { ...still, since: 0 }).caps).toBe(1) })
  it('Bewegung setzt den Zähler zurück', () => {
    let { s } = run(initialScan(), STABLE_NEEDED - 1, still); s = stepScan(s, { ...still, diff: 30 }).state; expect(s.stable).toBe(0)
    expect(stepScan(s, still).capture).toBe(false)
  })
  it('ohne Motiv oder bei zu großem/kleinem Motiv kein Auslösen', () => {
    for (const coverage of [undefined, 0.02, 0.97]) expect(run(initialScan(), 30, { diff: 0, coverage, since: 99 }).caps).toBe(0)
  })
  it('kleines Objekt (Ring): mit niedrigerer Mindestgröße wird ausgelöst', () => {
    const small = { diff: 0, coverage: 0.02, since: 0 }
    expect(run(initialScan(), 20, small).caps).toBe(0); expect(run(initialScan(), 20, { ...small, minCover: 0.01 }).caps).toBe(1)
  })
  it('nach dem Foto erst bei neuem Teil wieder scharf: gleiches Teil bleibt = kein Duplikat', () => {
    const first = run(initialScan(), STABLE_NEEDED, { ...still, since: 0 }); expect(first.caps).toBe(1)
    expect(run(first.s, 40, { ...still, since: 1 }).caps).toBe(0)                       // Teil bleibt im Bild
    const away = run(first.s, AWAY_NEEDED, { ...still, since: 40 }); expect(away.s.armed).toBe(true) // Teil weg
    expect(run(away.s, STABLE_NEEDED, { ...still, since: 40 }).caps).toBe(1)           // nächstes Teil
  })
  it('kurzer Ausreißer (Belichtung) schaltet nicht scharf', () => {
    const f = run(initialScan(), STABLE_NEEDED, still).s
    let s = stepScan(f, { ...still, since: 40 }).state; s = stepScan(s, { ...still, since: 1 }).state; expect(s.armed).toBe(false)
  })
})
