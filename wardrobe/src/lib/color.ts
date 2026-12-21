export type RGB = [number, number, number]
export type HSL = [number, number, number] // h 0-360, s/l 0-1

export const hexToRgb = (hex: string): RGB => {
  const h = hex.replace('#', '')
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(f, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export const rgbToHex = ([r, g, b]: RGB) =>
  '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')

export function rgbToHsl([r, g, b]: RGB): HSL {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}
export function hslToRgb([h, s, l]: HSL): RGB {
  h = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}
export const hexToHsl = (hex: string) => rgbToHsl(hexToRgb(hex))
export const hslToHex = (hsl: HSL) => rgbToHex(hslToRgb(hsl))
const rot = (hex: string, deg: number) => { const [h, s, l] = hexToHsl(hex); return hslToHex([h + deg, s, l]) }

export type PaletteKind = 'komplementaer' | 'analog' | 'triadisch' | 'tetradisch' | 'monochrom' | 'split'
export function palette(hex: string, kind: PaletteKind): string[] {
  const base = rgbToHex(hexToRgb(hex))
  switch (kind) {
    case 'komplementaer': return [base, rot(base, 180)]
    case 'analog': return [rot(base, -30), base, rot(base, 30)]
    case 'triadisch': return [base, rot(base, 120), rot(base, 240)]
    case 'tetradisch': return [base, rot(base, 90), rot(base, 180), rot(base, 270)]
    case 'split': return [base, rot(base, 150), rot(base, 210)]
    case 'monochrom': { const [h, s] = hexToHsl(base); return [0.2, 0.35, 0.5, 0.65, 0.8].map((l) => hslToHex([h, s, l])) }
  }
}

// ---- Farbnamen (Deutsch) ----
const NAMES: [string, string][] = [
  ['Schwarz', '#111111'], ['Anthrazit', '#3a3d42'], ['Grau', '#808080'], ['Hellgrau', '#c8c8c8'], ['Weiß', '#f8f8f6'],
  ['Creme', '#f2ead8'], ['Beige', '#d9c7a3'], ['Sand', '#c8b08a'], ['Camel', '#b58a52'], ['Braun', '#6b4528'], ['Schokobraun', '#3b2619'],
  ['Rot', '#d02a2a'], ['Bordeaux', '#6e1423'], ['Rosa', '#f2a9bf'], ['Altrosa', '#cf9a9f'], ['Pink', '#e0368b'],
  ['Orange', '#ef7d1f'], ['Terrakotta', '#bf5f3d'], ['Senfgelb', '#d4a21b'], ['Gelb', '#f2d330'],
  ['Hellgrün', '#9ed36a'], ['Grün', '#2f9e44'], ['Olivgrün', '#6b6b2c'], ['Dunkelgrün', '#1d4a33'], ['Mint', '#a8e0c6'],
  ['Türkis', '#1fb5ad'], ['Petrol', '#1b5e6b'], ['Hellblau', '#9cc8ee'], ['Himmelblau', '#4f9be0'], ['Blau', '#2b5fd0'],
  ['Dunkelblau', '#1b2a5c'], ['Marineblau', '#101a3f'], ['Jeansblau', '#4a6a94'], ['Flieder', '#c3a6e0'], ['Lila', '#7a3fb0'], ['Aubergine', '#401a4a'],
]
const dist = (a: RGB, b: RGB) => { const rm = (a[0] + b[0]) / 2; return (2 + rm / 256) * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + (2 + (255 - rm) / 256) * (a[2] - b[2]) ** 2 }
export const colorDistance = (a: string, b: string) => Math.sqrt(dist(hexToRgb(a), hexToRgb(b)))
export function colorName(hex: string): string {
  const c = hexToRgb(hex)
  return NAMES.reduce((best, n) => (dist(c, hexToRgb(n[1])) < dist(c, hexToRgb(best[1])) ? n : best))[0]
}

// ---- Dominante Farben (k-means) ----
export function dominantColors(px: Uint8ClampedArray, k = 3): string[] {
  const pts: RGB[] = []
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) pts.push([px[i], px[i + 1], px[i + 2]])
  if (!pts.length) return ['#808080']
  let cs: RGB[] = Array.from({ length: k }, (_, i) => pts[Math.floor(((i + 0.5) * pts.length) / k)])
  let groups: RGB[][] = []
  for (let it = 0; it < 12; it++) {
    groups = cs.map(() => [])
    for (const p of pts) {
      let bi = 0, bd = Infinity
      cs.forEach((c, i) => { const d = dist(p, c); if (d < bd) { bd = d; bi = i } })
      groups[bi].push(p)
    }
    cs = cs.map((c, i) => {
      const g = groups[i]
      return g.length ? [0, 1, 2].map((j) => g.reduce((s, p) => s + p[j], 0) / g.length) as RGB : c
    })
  }
  return cs.map((c, i) => ({ c, n: groups[i].length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).map((x) => rgbToHex(x.c))
}

// ---- Harmonie-Score ----
const isNeutral = (hex: string) => { const [, s, l] = hexToHsl(hex); return s < 0.14 || l < 0.12 || l > 0.92 }
const hueGap = (a: string, b: string) => { const d = Math.abs(hexToHsl(a)[0] - hexToHsl(b)[0]) % 360; return d > 180 ? 360 - d : d }

export function harmonyScore(colors: string[]): { score: number; notes: string[] } {
  const notes: string[] = []
  if (colors.length < 2) return { score: 0, notes: ['Wähle mindestens zwei Teile, um die Farben zu bewerten.'] }
  const chroma = colors.filter((c) => !isNeutral(c))
  const neutrals = colors.length - chroma.length
  let score = 82
  if (chroma.length === 0) { notes.push('Nur Neutraltöne: ruhig und immer stimmig.'); return { score: 92, notes } }
  if (chroma.length === 1) { notes.push(`Eine Farbe (${colorName(chroma[0])}) auf neutralem Grund: klassisch und sicher.`); return { score: 94, notes } }
  let worst = 0
  for (let i = 0; i < chroma.length; i++) for (let j = i + 1; j < chroma.length; j++) {
    const g = hueGap(chroma[i], chroma[j]), n = `${colorName(chroma[i])} + ${colorName(chroma[j])}`
    if (g <= 30) { score += 3; notes.push(`Analog: ${n} liegen eng beieinander und wirken harmonisch.`) }
    else if (g >= 160) { score += 2; notes.push(`Komplementär: ${n} wirkt kontrastreich.`) }
    else if (Math.abs(g - 120) <= 20) { notes.push(`Triadisch: ${n} ist lebendig, aber anspruchsvoll.`); score -= 6 }
    else { const p = g < 90 ? 14 : 10; score -= p; worst = Math.max(worst, p); notes.push(`${n} stehen unruhig zueinander.`) }
  }
  if (chroma.length > 3) { score -= 12; notes.push('Zu viele starke Farben, nimm eine davon neutral.') }
  else if (chroma.length === 3) score -= 6
  if (neutrals) { score += 4; notes.push('Neutrale Teile beruhigen den Look.') }
  return { score: Math.max(0, Math.min(100, Math.round(score))), notes: [...new Set(notes)] }
}

// ---- Barrierefreiheit ----
const lin = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
export const luminance = (hex: string) => { const [r, g, b] = hexToRgb(hex); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) }
export function contrastRatio(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
export type CVD = 'protanopie' | 'deuteranopie' | 'tritanopie'
const CVD_M: Record<CVD, number[]> = {
  protanopie: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopie: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopie: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
}
export function simulateCvd(hex: string, kind: CVD): string {
  const [r, g, b] = hexToRgb(hex), m = CVD_M[kind]
  return rgbToHex([r * m[0] + g * m[1] + b * m[2], r * m[3] + g * m[4] + b * m[5], r * m[6] + g * m[7] + b * m[8]])
}
