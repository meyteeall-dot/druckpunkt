# Wardrobe

Digitaler Kleiderschrank als installierbare Web-App (PWA). Alles läuft lokal im Browser (IndexedDB), kein Account, kein Backend.

## Starten
```bash
npm install
npm run dev        # Entwicklung
npm test           # Unit-Tests (Farblogik, Outfit-Logik)
npm run build && npm run preview
```

## Auf dem Handy installieren
1. Gebaute App (`dist/`) über HTTPS hosten (siehe unten) und die URL am Handy öffnen.
2. **Android (Chrome):** Menü ⋮ → „App installieren“ / „Zum Startbildschirm hinzufügen“.
3. **iPhone (Safari):** Teilen-Symbol → „Zum Home-Bildschirm“.

## Deployment (kostenlos)
`npm run build`, dann `dist/` auf Netlify (Drag & Drop), Vercel oder GitHub Pages legen. `base: './'` und HashRouter sind gesetzt, Unterpfade funktionieren.

## Hinweise
- Hintergrundentfernung (`@imgly/background-removal`) läuft lokal, lädt das Modell aber **beim ersten Mal aus dem Netz**. Danach wird es vom Browser gecacht. Schlägt es fehl, bleibt das Originalfoto.
- Backup: Profil → „Sichern (JSON)“. Gelöschte Teile liegen 30 Tage im Papierkorb.
- Texte stehen in `src/i18n/de.ts`, Trendfarben ebenfalls dort (manuell pflegbar).

## Struktur
`src/lib` (color, outfit, db, image, demo) · `src/pages` (5 Tabs + Item + Builder) · `src/components` · `src/i18n`

## Stand
Fertig: Phase 1–4 (Schrank, Outfit-Builder, Farbwelt), Kalender-Woche, Statistik, Inspiration inkl. Nachbauen/Wunschliste.
Planer (`/planer`): Wetter (Open-Meteo, Ort oder Standort nach Erlaubnis) mit Outfit-Vorschlag, Packliste/Kapselgarderobe mit Tagesplan, Anlass-Planer mit Dresscodes.
KI (optional, Phase 8): eigener Anthropic-Key unter Profil → KI. Foto-Analyse am Teil, Stylist-Chat (`/stylist`) mit Schrankbezug und „Im Builder öffnen“, Foto-Feedback, Token-Anzeige. Der Key liegt nur lokal in IndexedDB und ist nicht in der Sicherung. Der Browser ruft die API direkt auf (Header `anthropic-dangerous-direct-browser-access`), daher: nur den eigenen Key verwenden, nie eine öffentlich gehostete Instanz mit fremdem Key.
Offen: Morgen-Benachrichtigung (als PWA nicht zuverlässig), Wäsche-Tracker-Ansicht, Lookbook/PDF, Mode-Lexikon, virtuelle Anprobe, Sammlungen (derzeit über Tags), Kategorien-Verwaltung, Pinch-Gesten im Builder (derzeit Regler).
