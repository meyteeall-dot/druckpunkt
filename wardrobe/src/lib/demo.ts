import { db, setSetting, type Item } from './db'
import { hexToHsl, hslToHex, type HSL } from './color'
import { extractColors, resize } from './image'

type P = (x: CanvasRenderingContext2D) => void
const poly = (pts: number[][]): P => (x) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath() }
const SHAPES: Record<string, P> = {
  Oberteil: poly([[30, 15], [10, 30], [20, 42], [30, 36], [30, 88], [70, 88], [70, 36], [80, 42], [90, 30], [70, 15], [58, 22], [42, 22]]),
  Hose: poly([[30, 10], [70, 10], [74, 92], [54, 92], [50, 38], [46, 92], [26, 92]]),
  Rock: poly([[34, 12], [66, 12], [84, 88], [16, 88]]),
  Kleid: poly([[38, 8], [44, 8], [50, 20], [56, 8], [62, 8], [66, 38], [84, 90], [16, 90], [34, 38]]),
  Jacke: poly([[32, 12], [12, 26], [8, 80], [20, 82], [28, 44], [28, 90], [72, 90], [72, 44], [80, 82], [92, 80], [88, 26], [68, 12], [50, 26]]),
  Schuhe: poly([[10, 58], [38, 54], [50, 44], [62, 56], [92, 60], [92, 76], [10, 76]]),
  Tasche: poly([[20, 38], [80, 38], [84, 86], [16, 86]]),
  Accessoires: poly([[8, 44], [92, 44], [92, 56], [8, 56]]),
  Mütze: (x) => { x.beginPath(); x.arc(50, 60, 32, Math.PI, 0); x.lineTo(92, 66); x.lineTo(8, 66); x.closePath() },
}

// Schmuck wird gezeichnet (Linien/Füllungen statt Flächenform), je Typ.
const JEWEL: Record<string, (x: CanvasRenderingContext2D, fill: CanvasGradient) => void> = {
  Kette: (x, f) => { x.strokeStyle = f; x.lineWidth = 3; x.beginPath(); x.arc(50, 14, 40, 0.12 * Math.PI, 0.88 * Math.PI); x.stroke(); x.fillStyle = f; x.beginPath(); x.arc(50, 54, 3.2, 0, 7); x.fill() },
  Anhänger: (x, f) => { x.strokeStyle = f; x.lineWidth = 2.4; x.beginPath(); x.arc(50, 22, 6, 0, 7); x.stroke(); x.fillStyle = f; x.beginPath(); x.moveTo(50, 36); x.bezierCurveTo(84, 48, 62, 82, 50, 84); x.bezierCurveTo(38, 82, 16, 48, 50, 36); x.fill() },
  Ring: (x, f) => { x.strokeStyle = f; x.lineWidth = 9; x.beginPath(); x.arc(50, 60, 26, 0, 7); x.stroke(); x.fillStyle = '#e8f1ff'; x.beginPath(); x.moveTo(50, 22); x.lineTo(60, 32); x.lineTo(50, 40); x.lineTo(40, 32); x.fill() },
  Ohrringe: (x, f) => { x.strokeStyle = f; x.lineWidth = 4; for (const cx of [30, 70]) { x.beginPath(); x.arc(cx, 46, 16, 0, 7); x.stroke() } },
  Armband: (x, f) => { x.strokeStyle = f; x.lineWidth = 9; x.beginPath(); x.ellipse(50, 54, 36, 28, 0, 0, 7); x.stroke() },
  Uhr: (x, f) => { x.fillStyle = f; x.fillRect(38, 6, 24, 88); x.fillStyle = '#fffdf8'; x.beginPath(); x.arc(50, 50, 20, 0, 7); x.fill(); x.strokeStyle = '#3a3d42'; x.lineWidth = 2.5; x.stroke(); x.beginPath(); x.moveTo(50, 50); x.lineTo(50, 36); x.moveTo(50, 50); x.lineTo(60, 54); x.stroke() },
  Brosche: (x, f) => { x.fillStyle = f; x.beginPath(); for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2, r = k % 2 ? 14 : 32; x.lineTo(50 + r * Math.cos(a), 50 + r * Math.sin(a)) } x.fill() },
}
export async function drawGarment(category: string, hex: string, canvasPx = 600): Promise<Blob> {
  const c = document.createElement('canvas'); c.width = c.height = canvasPx
  const x = c.getContext('2d')!; x.scale(canvasPx / 100, canvasPx / 100)
  const shape = SHAPES[category] ?? SHAPES.Accessoires
  const jewel = JEWEL[category]
  const [h, s, l] = hexToHsl(hex)
  const g = x.createLinearGradient(0, 0, 100, 100); g.addColorStop(0, hslToHex([h, s, Math.min(0.95, l + 0.08)] as HSL)); g.addColorStop(1, hslToHex([h, s, Math.max(0.05, l - 0.08)] as HSL))
  if (jewel) { jewel(x, g); return new Promise((res) => c.toBlob((b) => res(b!), 'image/png')) }
  x.fillStyle = g; x.strokeStyle = hslToHex([h, s, Math.max(0.04, l - 0.18)] as HSL); x.lineWidth = 1.2; x.lineJoin = 'round'
  shape(x); x.fill(); x.stroke()
  if (category === 'Tasche') { x.beginPath(); x.arc(50, 38, 16, Math.PI, 0); x.lineWidth = 2.5; x.stroke() }
  if (category === 'Schuhe') { x.fillStyle = '#ffffffaa'; x.fillRect(10, 72, 82, 4) }
  return new Promise((res) => c.toBlob((b) => res(b!), 'image/png'))
}

// [Name, Kategorie, Hex, Marke, Saisons, Anlässe, Preis, getragen]
const D: [string, string, string, string, string, string, number, number][] = [
  ['Weißes Basic-Shirt', 'Oberteil', '#f8f8f6', 'Uniqlo', 'Frühling,Sommer,Herbst', 'Alltag,Arbeit', 15, 22],
  ['Schwarzes Longsleeve', 'Oberteil', '#151515', 'COS', 'Herbst,Winter', 'Alltag,Date', 35, 14],
  ['Marine-Pullover', 'Oberteil', '#101a3f', 'Armedangels', 'Herbst,Winter', 'Alltag,Arbeit', 79, 9],
  ['Senf-Strick', 'Oberteil', '#d4a21b', 'Monki', 'Herbst,Winter', 'Alltag,Date', 49, 4],
  ['Gestreiftes Shirt', 'Oberteil', '#4a6a94', 'Zara', 'Frühling,Sommer', 'Alltag', 25, 7],
  ['Olive Bluse', 'Oberteil', '#6b6b2c', 'Mango', 'Frühling,Herbst', 'Arbeit,Date', 39, 3],
  ['Rosa Hemd', 'Oberteil', '#f2a9bf', 'H&M', 'Frühling,Sommer', 'Arbeit,Date', 30, 2],
  ['Grauer Hoodie', 'Oberteil', '#808080', 'Carhartt', 'Herbst,Winter', 'Alltag,Sport', 89, 18],
  ['Bordeaux-Top', 'Oberteil', '#6e1423', 'Weekday', 'Herbst,Winter', 'Party,Date', 22, 1],
  ['Hellblaues Hemd', 'Oberteil', '#9cc8ee', 'Esprit', 'Frühling,Sommer', 'Arbeit', 40, 5],
  ['Jeans Straight', 'Hose', '#4a6a94', "Levi's", 'Frühling,Sommer,Herbst,Winter', 'Alltag', 99, 40],
  ['Schwarze Slim Hose', 'Hose', '#151515', 'Zara', 'Herbst,Winter,Frühling', 'Arbeit,Party', 45, 20],
  ['Beige Chino', 'Hose', '#d9c7a3', 'Dockers', 'Frühling,Sommer', 'Alltag,Arbeit', 70, 12],
  ['Olive Cargo', 'Hose', '#6b6b2c', 'Dickies', 'Herbst', 'Alltag', 65, 6],
  ['Graue Jogger', 'Hose', '#3a3d42', 'Nike', 'Herbst,Winter', 'Sport,Alltag', 55, 15],
  ['Camel Faltenrock', 'Rock', '#b58a52', '& Other Stories', 'Herbst,Winter', 'Arbeit,Date', 69, 4],
  ['Schwarzer Midirock', 'Rock', '#151515', 'COS', 'Frühling,Herbst', 'Party,Festlich', 59, 3],
  ['Terrakotta-Kleid', 'Kleid', '#bf5f3d', 'Mango', 'Sommer,Frühling', 'Date,Festlich', 79, 2],
  ['Dunkelgrünes Kleid', 'Kleid', '#1d4a33', 'Reformation', 'Herbst,Winter', 'Festlich,Party', 120, 0],
  ['Schwarzer Blazer', 'Jacke', '#151515', 'Zara', 'Frühling,Herbst', 'Arbeit,Festlich', 90, 11],
  ['Camel Mantel', 'Jacke', '#b58a52', 'Massimo Dutti', 'Herbst,Winter', 'Arbeit,Alltag', 199, 16],
  ['Jeansjacke', 'Jacke', '#4a6a94', "Levi's", 'Frühling,Herbst', 'Alltag', 85, 8],
  ['Olive Parka', 'Jacke', '#6b6b2c', 'Fjällräven', 'Winter,Herbst', 'Alltag,Reise', 220, 13],
  ['Weiße Sneaker', 'Schuhe', '#f2f2ee', 'Adidas', 'Frühling,Sommer,Herbst', 'Alltag', 90, 35],
  ['Schwarze Boots', 'Schuhe', '#1a1512', 'Dr. Martens', 'Herbst,Winter', 'Alltag,Party', 160, 25],
  ['Braune Loafer', 'Schuhe', '#6b4528', 'Sebago', 'Frühling,Herbst', 'Arbeit,Date', 130, 6],
  ['Schwarze Tasche', 'Tasche', '#151515', 'Mansur Gavriel', 'Frühling,Sommer,Herbst,Winter', 'Alltag,Arbeit', 180, 30],
  ['Brauner Gürtel', 'Accessoires', '#6b4528', 'Hugo', 'Frühling,Sommer,Herbst,Winter', 'Alltag,Arbeit', 40, 20],
  ['Senfgelber Schal', 'Accessoires', '#d4a21b', 'Acne', 'Winter,Herbst', 'Alltag', 45, 10],
  ['Graue Beanie', 'Mütze', '#3a3d42', 'Carhartt', 'Winter', 'Alltag,Sport', 25, 9],
]
// [Name, Typ, Hex, Status, gehört zu (Index in dieser Liste)]
const J: [string, string, string, Item['status'], number?][] = [
  ['Goldkette fein', 'Kette', '#d4af37', 'broken'], ['Herz-Anhänger', 'Anhänger', '#d4af37', 'clean', 0], ['Silberkette 45 cm', 'Kette', '#c0c0c0', 'clean'],
  ['Silberring schlicht', 'Ring', '#c0c0c0', 'clean'], ['Siegelring', 'Ring', '#d4af37', 'lost'], ['Creolen Gold', 'Ohrringe', '#d4af37', 'clean'],
  ['Lederarmband', 'Armband', '#6b4528', 'clean'], ['Silberuhr', 'Uhr', '#c0c0c0', 'clean'],
]
export async function loadDemo() {
  const items: Item[] = []
  for (const [i, [name, category, hex, brand, seasons, occ, price, worn]] of D.entries()) {
    const img = await drawGarment(category, hex)
    const colors = await extractColors(img, 2)
    items.push({
      name, category, brand, color: hex, colors: [hex, ...colors.filter((c) => c !== hex).slice(0, 1)], pattern: 'uni',
      seasons: seasons.split(','), occasions: occ.split(','), fit: 'regular', price, condition: 'gut', tags: ['demo'],
      fav: i % 9 === 0, status: 'clean', wornCount: worn, lastWorn: worn ? Date.now() - (i % 12) * 7 * 864e5 : undefined,
      img, thumb: await resize(img, 320, 'image/webp'), createdAt: Date.now() - i * 1000,
    })
  }
  const jewels: Item[] = []
  for (const [k, [name, sub, hex, status]] of J.entries()) {
    const img = await drawGarment(sub, hex)
    jewels.push({ name, category: 'Schmuck', sub, color: hex, colors: [hex], pattern: 'uni', seasons: [], occasions: [], fit: 'regular', condition: 'gut', tags: ['demo'], fav: false, status, wornCount: 5 + k, notes: status === 'broken' ? 'Verschluss gerissen, Anhänger hing daran.' : status === 'lost' ? 'Seit dem Urlaub weg.' : undefined, img, thumb: await resize(img, 320, 'image/webp'), createdAt: Date.now() - (40 + k) * 1000 })
  }
  const ids = await db.items.bulkAdd([...items, ...jewels], { allKeys: true }) as number[]
  for (const [k, row] of J.entries()) if (row[4] !== undefined) { // Paare wechselseitig verknüpfen
    const [a, b] = [ids[items.length + k], ids[items.length + row[4]]]
    await db.items.update(a, { pairedWith: [b] }); await db.items.update(b, { pairedWith: [a] })
  }
  await setSetting('demo', true)
}
