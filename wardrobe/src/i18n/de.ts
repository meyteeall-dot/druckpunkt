// Alle sichtbaren Texte zentral. Für andere Sprachen diese Datei kopieren.
export const t = {
  tabs: { closet: 'Schrank', outfits: 'Outfits', inspo: 'Inspiration', colors: 'Farben', profile: 'Profil' },
  categories: ['Oberteil', 'Hose', 'Rock', 'Kleid', 'Jacke', 'Schuhe', 'Tasche', 'Accessoires', 'Schmuck', 'Mütze', 'Sportkleidung', 'Unterwäsche'],
  seasons: ['Frühling', 'Sommer', 'Herbst', 'Winter'],
  occasions: ['Alltag', 'Arbeit', 'Date', 'Party', 'Sport', 'Festlich', 'Reise'],
  patterns: ['uni', 'gestreift', 'kariert', 'geblümt', 'Print'],
  fits: ['oversized', 'slim', 'regular'],
  conditions: ['neu', 'sehr gut', 'gut', 'gebraucht'],
  statuses: { clean: 'Sauber', laundry: 'In Wäsche', repair: 'In Reparatur', lent: 'Verliehen', sold: 'Aussortiert', broken: 'Kaputt', lost: 'Verloren' } as Record<string, string>,
  styles: ['casual', 'streetwear', 'elegant', 'sportlich', 'minimalistisch', 'vintage', 'Y2K', 'Business', 'boho', 'preppy'],
  moods: ['entspannt', 'selbstbewusst', 'verspielt', 'seriös', 'mutig'],
  palettes: { komplementaer: 'Komplementär', analog: 'Analog', triadisch: 'Triadisch', tetradisch: 'Tetradisch', monochrom: 'Monochrom', split: 'Split-Komplementär' } as Record<string, string>,
  psychology: [
    ['Rot', '#d02a2a', 'Energie, Mut, Aufmerksamkeit', 'Date, Party, Auftritte'],
    ['Blau', '#2b5fd0', 'Ruhe, Vertrauen, Seriosität', 'Arbeit, Vorstellungsgespräch'],
    ['Grün', '#2f9e44', 'Ausgleich, Natur, Frische', 'Alltag, Reise, Freizeit'],
    ['Gelb', '#f2d330', 'Optimismus, Wärme, Spiel', 'Sommer, Festival, Laune heben'],
    ['Schwarz', '#111111', 'Eleganz, Stärke, Distanz', 'Festlich, Abend, Business'],
    ['Weiß', '#f8f8f6', 'Klarheit, Leichtigkeit', 'Sommer, minimalistische Looks'],
    ['Rosa', '#f2a9bf', 'Sanftheit, Spiel, Zuneigung', 'Date, Brunch, Frühling'],
    ['Braun', '#6b4528', 'Bodenständigkeit, Wärme', 'Herbst, Alltag, Vintage'],
  ],
  // Pflegbare Liste, keine Live-Daten. Hier einfach anpassen.
  trends: { saison: 'Winter 2026/27', farben: ['#6e1423', '#1d4a33', '#c8b08a', '#4a6a94', '#d9663a', '#3a3d42'] },
  onboarding: { title: 'Willkommen bei Wardrobe', name: 'Wie heißt du?', style: 'Welche Stile magst du?', tone: 'Dein Unterton', fav: 'Lieblingsfarben', demo: 'Mit Demo-Schrank starten (30 Beispielteile)' },
}
export const JEWEL_TYPES = ['Kette', 'Anhänger', 'Ring', 'Ohrringe', 'Armband', 'Uhr', 'Brosche'] as const
export const AREAS = ['Kleidung', 'Schuhe', 'Schmuck'] as const
export const areaOf = (cat: string) => (cat === 'Schuhe' ? 'Schuhe' : cat === 'Schmuck' ? 'Schmuck' : 'Kleidung')
export const COLOR_QUIZ = [
  { q: 'Hautton', a: [['hell mit rosigem Schimmer', -1], ['elfenbein/pfirsich', 1], ['olive/neutral', 0], ['dunkel', 0]] },
  { q: 'Haarfarbe (natürlich)', a: [['aschblond/dunkelbraun-kühl', -1], ['goldblond/rotbraun', 1], ['schwarz', -1], ['mittelbraun', 0]] },
  { q: 'Augenfarbe', a: [['blau/grau', -1], ['grün/hasel/bernstein', 1], ['dunkelbraun', 0]] },
  { q: 'Adern am Handgelenk', a: [['bläulich/violett', -1], ['grünlich', 1], ['beides/unklar', 0]] },
  { q: 'Welcher Schmuck wirkt besser?', a: [['Silber', -1], ['Gold', 1], ['beides gleich', 0]] },
] as { q: string; a: [string, number][] }[]
export const UNDERTONES = {
  kalt: { title: 'Kühler Unterton', good: ['#1b2a5c', '#7a3fb0', '#2b5fd0', '#e0368b', '#808080', '#f8f8f6'], avoid: ['#d4a21b', '#bf5f3d', '#b58a52'], note: 'Blau-basierte Farben, Silber, Beerentöne.' },
  warm: { title: 'Warmer Unterton', good: ['#bf5f3d', '#d4a21b', '#6b6b2c', '#b58a52', '#2f9e44', '#f2ead8'], avoid: ['#e0368b', '#c3a6e0', '#808080'], note: 'Gelb-basierte Farben, Gold, Erdtöne.' },
  neutral: { title: 'Neutraler Unterton', good: ['#1d4a33', '#1b5e6b', '#cf9a9f', '#4a6a94', '#d9c7a3', '#6e1423'], avoid: ['#f2d330'], note: 'Du verträgst warm und kühl, gedeckte Töne stehen dir besonders.' },
}

// Anlass-Planer: occasion = Filter für Schrankteile (siehe t.occasions)
export const EVENTS = [
  { name: 'Hochzeit', occasion: 'Festlich', code: 'Festlich bis Cocktail', dos: 'Gedeckte oder kräftige Farben, Kleid oder Anzug, geschlossene Schuhe.', donts: 'Weiß und Creme (der Braut vorbehalten), Jeans, Sneaker.' },
  { name: 'Vorstellungsgespräch', occasion: 'Arbeit', code: 'Business Casual bis Business', dos: 'Ruhige Farben, saubere Schnitte, Blazer oder Hemd, gepflegte Schuhe.', donts: 'Auffällige Prints, Löcher, zu viel Haut.' },
  { name: 'Date', occasion: 'Date', code: 'Smart Casual', dos: 'Etwas, worin du dich wohlfühlst, eine Farbe, die dir steht.', donts: 'Neue, ungetestete Schuhe; zu steife Looks.' },
  { name: 'Party', occasion: 'Party', code: 'Dressed up', dos: 'Ein Statement-Teil, Schuhe, in denen du tanzen kannst.', donts: 'Alles gleichzeitig auffällig machen.' },
  { name: 'Festival', occasion: 'Alltag', code: 'Praktisch und bunt', dos: 'Bequeme Schuhe, Schichten für kühle Nächte, kleine Tasche.', donts: 'Empfindliche Stoffe, Schuhe ohne Halt.' },
  { name: 'Business-Dinner', occasion: 'Arbeit', code: 'Business Smart', dos: 'Dunkle, edle Töne, dezente Accessoires.', donts: 'Sportkleidung, grelle Farben.' },
] as const
