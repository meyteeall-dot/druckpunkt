// Redaktionelle Inhalte, komplett offline. Einfach hier erweitern.
export interface Term { term: string; group: string; shape: string; text: string }
export const LEXICON: Term[] = [
  { term: 'Chino', group: 'Hosen', shape: 'Hose', text: 'Schmale bis gerade Baumwollhose aus Twill, zwischen Jeans und Anzughose. Vielseitigster Business-Casual-Klassiker.' },
  { term: 'Cargo', group: 'Hosen', shape: 'Hose', text: 'Weite Hose mit aufgesetzten Seitentaschen. Streetwear, funktional, gern mit schmalem Oberteil kombinieren.' },
  { term: 'Culotte', group: 'Hosen', shape: 'Hose', text: 'Weit geschnittene Hose, die zwischen Knie und Wade endet. Streckt mit hohen Schuhen oder Absatz.' },
  { term: 'Palazzo', group: 'Hosen', shape: 'Hose', text: 'Sehr weite, fließende Hose mit hohem Bund. Elegant, braucht ein figurnahes Oberteil.' },
  { term: 'Bootcut', group: 'Hosen', shape: 'Hose', text: 'Am Knie schmal, unten leicht ausgestellt. Streckt die Beine, passt zu Boots.' },
  { term: 'Slim Fit', group: 'Schnitte', shape: 'Hose', text: 'Körpernah, aber nicht eng. Gerader Schnitt von Hüfte bis Saum.' },
  { term: 'Oversized', group: 'Schnitte', shape: 'Oberteil', text: 'Bewusst zu groß geschnitten, mit abgesenkter Schulter. Unten schmal kombinieren, damit die Silhouette steht.' },
  { term: 'Boxy', group: 'Schnitte', shape: 'Oberteil', text: 'Kastenförmig, kurz und breit. Wirkt modern, besonders zu High-Waist-Hosen.' },
  { term: 'A-Linie', group: 'Schnitte', shape: 'Rock', text: 'Oben schmal, unten weiter, wie der Buchstabe A. Schmeichelt fast jeder Figur.' },
  { term: 'Wickelkleid', group: 'Schnitte', shape: 'Kleid', text: 'Wird seitlich überkreuzt und gebunden. Betont die Taille, passt sich gut an.' },
  { term: 'Empire', group: 'Schnitte', shape: 'Kleid', text: 'Schnitt mit Taille direkt unter der Brust, darunter fließend. Bequem und verspielt.' },
  { term: 'Einreiher', group: 'Blazer', shape: 'Jacke', text: 'Blazer mit einer Knopfreihe. Standard fürs Büro, klassisch und schlank.' },
  { term: 'Zweireiher', group: 'Blazer', shape: 'Jacke', text: 'Zwei Knopfreihen, überlappende Front. Kräftiger Auftritt, braucht Haltung.' },
  { term: 'Trenchcoat', group: 'Jacken', shape: 'Jacke', text: 'Zweireihiger Mantel mit Gürtel und Schulterklappen. Zeitloser Übergangsmantel.' },
  { term: 'Bomberjacke', group: 'Jacken', shape: 'Jacke', text: 'Kurze Jacke mit Bündchen an Saum und Armen. Sportlich-lässig.' },
  { term: 'V-Ausschnitt', group: 'Ausschnitte', shape: 'Oberteil', text: 'Streckt den Hals und das Gesicht. Gut für Business und Layering.' },
  { term: 'U-Boot', group: 'Ausschnitte', shape: 'Oberteil', text: 'Breiter, flacher Ausschnitt, der von Schulter zu Schulter reicht. Elegant, französisch.' },
  { term: 'Rollkragen', group: 'Ausschnitte', shape: 'Oberteil', text: 'Eng anliegender, hoher Kragen. Warm, minimalistisch, ideal unter Blazern.' },
  { term: 'Wasserfall', group: 'Ausschnitte', shape: 'Oberteil', text: 'Locker fallende Stoffwellen am Ausschnitt. Weiblich, weich.' },
  { term: 'Leinen', group: 'Stoffe', shape: 'Oberteil', text: 'Atmungsaktiv, kühl, knittert charmant. Sommerstoff schlechthin.' },
  { term: 'Merino', group: 'Stoffe', shape: 'Oberteil', text: 'Feine Wolle, wärmt, kratzt kaum und neutralisiert Geruch. Seltener waschen.' },
  { term: 'Kaschmir', group: 'Stoffe', shape: 'Oberteil', text: 'Sehr weiche, warme Ziegenwolle. Teuer, schonend waschen und flach trocknen.' },
  { term: 'Tweed', group: 'Stoffe', shape: 'Jacke', text: 'Grob gewebte Wolle, robust und warm. Britischer Landhaus-Look.' },
  { term: 'Denim', group: 'Stoffe', shape: 'Hose', text: 'Fester Baumwollköper, meist indigoblau. Je länger getragen, desto persönlicher.' },
  { term: 'Satin', group: 'Stoffe', shape: 'Kleid', text: 'Glänzende Oberfläche, glatt und fließend. Abendlich, empfindlich bei Wasserflecken.' },
  { term: 'Loafer', group: 'Schuhe', shape: 'Schuhe', text: 'Slipper ohne Schnürung. Passt zu Chino, Jeans und Anzug.' },
  { term: 'Derby', group: 'Schuhe', shape: 'Schuhe', text: 'Schnürschuh mit offener Schnürung, robuster und lässiger als der Oxford.' },
  { term: 'Chelsea Boots', group: 'Schuhe', shape: 'Schuhe', text: 'Knöchelhoch mit Gummizug an der Seite. Passen zu fast allem.' },
  { term: 'Mules', group: 'Schuhe', shape: 'Schuhe', text: 'Vorn geschlossen, hinten offen. Bequem, elegant bis lässig.' },
  { term: 'Brogues', group: 'Schuhe', shape: 'Schuhe', text: 'Schuhe mit Lochmuster (Lochung) am Leder. Klassischer britischer Stil.' },
  { term: 'Creolen', group: 'Schmuck', shape: 'Ohrringe', text: 'Runde Ohrringe, von dezent bis groß. Passen zu Alltag und Abend, am besten bei zurückgesteckten Haaren.' },
  { term: 'Choker', group: 'Schmuck', shape: 'Kette', text: 'Eng am Hals anliegende Kette. Wirkt grafisch, passt zu U-Boot- und Trägerausschnitten.' },
  { term: 'Gliederkette', group: 'Schmuck', shape: 'Kette', text: 'Kette aus ineinandergreifenden Ringen. Robust, zeitlos, gut zum Schichten mit feinen Ketten.' },
  { term: 'Layering', group: 'Schmuck', shape: 'Kette', text: 'Mehrere Ketten in verschiedenen Längen übereinander. Faustregel: Abstand von etwa 5 cm, ein Anhänger als Blickfang.' },
  { term: 'Siegelring', group: 'Schmuck', shape: 'Ring', text: 'Ring mit flacher, oft gravierter Platte. Klassisch am kleinen Finger.' },
  { term: 'Statement-Piece', group: 'Schmuck', shape: 'Brosche', text: 'Ein auffälliges Schmuckstück. Alles andere dezent halten, damit es wirkt.' },
]

export const CARE_SYMBOLS: { label: string; meaning: string; icon: 'tub' | 'tri' | 'sq' | 'iron' | 'circ'; num?: string; cross?: boolean; hand?: boolean }[] = [
  { label: 'Waschen 30 °C', meaning: 'Schonwaschgang, ideal für Dunkles, Wolle und Empfindliches.', icon: 'tub', num: '30' },
  { label: 'Waschen 40 °C', meaning: 'Normalwäsche für Alltagsstoffe und Mischgewebe.', icon: 'tub', num: '40' },
  { label: 'Waschen 60 °C', meaning: 'Kochfeste Baumwolle, Bettwäsche, Handtücher.', icon: 'tub', num: '60' },
  { label: 'Handwäsche', meaning: 'Nur von Hand waschen, nicht auswringen.', icon: 'tub', hand: true },
  { label: 'Nicht waschen', meaning: 'Chemische Reinigung nutzen.', icon: 'tub', cross: true },
  { label: 'Bleichen erlaubt', meaning: 'Dreieck leer: Chlorbleiche erlaubt (selten bei Farbigem).', icon: 'tri' },
  { label: 'Nicht bleichen', meaning: 'Durchgestrichenes Dreieck: keine Bleichmittel.', icon: 'tri', cross: true },
  { label: 'Trockner erlaubt', meaning: 'Kreis im Quadrat: Trommeltrocknung möglich.', icon: 'sq' },
  { label: 'Nicht in den Trockner', meaning: 'Durchgestrichen: an der Luft trocknen.', icon: 'sq', cross: true },
  { label: 'Bügeln, mittel', meaning: 'Zwei Punkte: bis 150 °C (Baumwolle, Polyester).', icon: 'iron', num: '••' },
  { label: 'Nicht bügeln', meaning: 'Durchgestrichenes Bügeleisen: Dämpfen statt Bügeln.', icon: 'iron', cross: true },
  { label: 'Reinigung', meaning: 'Kreis: professionelle Reinigung. Ein Buchstabe nennt das Mittel.', icon: 'circ' },
]
export const STAINS: [string, string][] = [
  ['Rotwein', 'Sofort mit Salz oder Mineralwasser abtupfen (nicht reiben), kalt ausspülen, dann waschen.'],
  ['Kaffee/Tee', 'Kalt ausspülen, mit etwas Gallseife oder Spülmittel einreiben, bei 40 °C waschen.'],
  ['Fett/Öl', 'Mit Speisestärke oder Babypuder bestreuen, 30 Minuten warten, ausbürsten, dann waschen.'],
  ['Gras', 'Mit Spiritus oder Gallseife vorbehandeln, bei Baumwolle heiß, sonst lauwarm waschen.'],
  ['Schweiß/Deo', 'Mit Essigwasser einweichen (1:3), danach waschen. Später nie heiß, sonst setzt es sich fest.'],
  ['Blut', 'Nur kalt behandeln! Heißes Wasser fixiert Eiweiß. Mit kaltem Salzwasser auswaschen.'],
]
export const STORAGE = [
  'Schmuck einzeln lagern (Beutel oder Fach), damit Ketten sich nicht verknoten und nichts zerkratzt. Silber trocken und luftdicht aufbewahren.',
  'Strick liegend falten statt aufhängen, sonst leiern Schultern aus.',
  'Blazer und Hemden auf breite Bügel, Hosen am Bund oder gefaltet.',
  'Leder und Wolle atmen lassen: keine Plastikhüllen, lieber Baumwollbeutel.',
  'Zedernholz oder Lavendel statt Mottenkugeln, und nur saubere Teile einlagern.',
  'Schuhe mit Schuhspannern lagern, vorher trocknen lassen.',
]

export const PROPORTIONS: { title: string; rule: string; tip: string; top: string; bottom: string }[] = [
  { title: 'Oben weit, unten schmal', rule: 'Ein Volumen pro Look.', tip: 'Oversized Pullover zu schmaler Hose oder Skinny Jeans. Die Silhouette bleibt klar.', top: '#8a9ab0', bottom: '#2a2f3a' },
  { title: 'Oben kurz, unten weit', rule: 'Die Taille zeigen.', tip: 'Cropped Shirt oder Pullover zu High-Waist-Weite. Streckt die Beine optisch.', top: '#d9a96b', bottom: '#4a6a94' },
  { title: 'Drittel-Regel', rule: 'Teile den Körper nicht in der Mitte.', tip: 'Oberteil leicht in den Bund stecken: Verhältnis etwa 1:2 statt 1:1.', top: '#e9e2d2', bottom: '#3a3d42' },
  { title: 'Ton in Ton', rule: 'Eine Farbfamilie wirkt lang.', tip: 'Von Kopf bis Fuß in Nuancen einer Farbe streckt und wirkt teuer.', top: '#b58a52', bottom: '#8a6a3c' },
  { title: 'Ein Akzent', rule: 'Nur ein Blickfang.', tip: 'Knallige Farbe, Print oder Statement-Schuh: eins davon, der Rest ruhig.', top: '#d02a2a', bottom: '#151515' },
  { title: 'Lagen (Layering)', rule: 'Länge staffeln.', tip: 'Lange Jacke über kürzerem Pullover über Hemd: sichtbare Kanten, aber unterschiedliche Längen.', top: '#6b6b2c', bottom: '#d9c7a3' },
  { title: 'Schuhe verlängern', rule: 'Hautton oder Hosenfarbe.', tip: 'Schuhe in Ton der Hose lassen die Beine länger wirken.', top: '#f8f8f6', bottom: '#151515' },
]

export const STYLE_QUIZ: { q: string; a: [string, string[]][] }[] = [
  { q: 'Dein Lieblings-Oberteil?', a: [['Weißes T-Shirt', ['minimalistisch', 'casual']], ['Oversized Hoodie', ['streetwear', 'sportlich']], ['Hemd oder Bluse', ['elegant', 'Business']], ['Vintage-Fundstück', ['vintage', 'boho']]] },
  { q: 'Welche Farben ziehst du an?', a: [['Schwarz, Weiß, Grau', ['minimalistisch', 'elegant']], ['Erdtöne', ['boho', 'vintage']], ['Knallig und bunt', ['Y2K', 'streetwear']], ['Marine und Beige', ['preppy', 'casual']]] },
  { q: 'Dein perfekter Samstag?', a: [['Café und Stadtbummel', ['casual', 'minimalistisch']], ['Sneaker-Laden und Konzert', ['streetwear', 'Y2K']], ['Brunch und Museum', ['elegant', 'preppy']], ['Flohmarkt', ['vintage', 'boho']]] },
  { q: 'Welche Schuhe?', a: [['Weiße Sneaker', ['casual', 'minimalistisch']], ['Chunky Sneaker', ['streetwear', 'Y2K']], ['Loafer oder Pumps', ['elegant', 'Business']], ['Boots', ['vintage', 'boho']]] },
  { q: 'Wie wichtig sind Trends?', a: [['Egal, ich bleibe zeitlos', ['minimalistisch', 'elegant']], ['Ich mixe gern', ['casual', 'streetwear']], ['Ich liebe sie', ['Y2K', 'streetwear']], ['Lieber alt als neu', ['vintage', 'boho']]] },
  { q: 'Dein Arbeitsoutfit?', a: [['Blazer und Hose', ['Business', 'elegant']], ['Jeans und Strick', ['casual', 'preppy']], ['Bequem und sportlich', ['sportlich', 'casual']], ['Ich trage, was ich will', ['boho', 'streetwear']]] },
]

export const CHALLENGES = [
  'Trag heute etwas Grünes.', 'Kombiniere zwei Teile, die du noch nie zusammen getragen hast.', 'Ein Look komplett Ton in Ton.', 'Trag das Teil, das am längsten im Schrank liegt.',
  'Probiere einen Look nur mit Neutralfarben.', 'Ein Statement-Accessoire, sonst alles ruhig.', 'Trag Schuhe, die du lange nicht anhattest.', 'Schichte drei Lagen übereinander.',
  'Heute mit Streifen oder Karo.', 'Trag eine Farbe, die du sonst meidest.', 'Stecke dein Oberteil in den Bund (Drittel-Regel).', 'Kombiniere sportlich mit elegant.',
  'Ein Look in nur zwei Farben.', 'Trag etwas Rotes, auch nur als Detail.', 'Wähle dein Outfit in 3 Minuten, ohne Überlegen.', 'Trag etwas Blaues und etwas Braunes zusammen.',
  'Heute ein Look mit Gürtel.', 'Trag dein Lieblingsteil auf eine neue Art.', 'Ein Outfit aus ausschließlich Basics.', 'Etwas Gelbes, als Lichtblick.',
]
