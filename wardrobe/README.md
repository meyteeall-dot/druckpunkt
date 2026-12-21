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

## Funktionen
- **Schrank:** Foto per Kamera/Galerie (mehrfach), automatische Hintergrundentfernung mit Zuschnitt aufs Motiv (mittig im Quadrat; ohne Modell Zuschnitt nach Hintergrundfarbe) und Farberkennung, Suche, Filter, Sortierung, Sammlungen (Tags), Mehrfachauswahl, Status (Wäsche, Reparatur, verliehen), Papierkorb 30 Tage, Rückgängig-Toasts.
- **Auto-Scan:** Teil vor die Kamera halten, es wird automatisch aufgenommen, freigestellt und gespeichert. Der Scanner schätzt aus Größe und Form, ob Kleidung, Schuhe oder Schmuck im Bild ist (oder du stellst den Bereich fest ein). Optional KI-Tags für Material und Muster.
- **Schmuck:** Eigener Bereich mit Typen (Kette, Anhänger, Ring …), Zusammengehörigkeit (Anhänger ↔ Kette), Status kaputt/verloren mit Ersatzvorschlag, Einbindung in Outfits.
- **Foto-Editor:** drehen (90°/180°), Wärme, Helligkeit, Sättigung, Auto-Weißabgleich gegen warmes Zimmerlicht, Hintergrund von Hand wegradieren oder zurückholen. Dazu weitere Ansichten pro Teil (z. B. Weste offen und zu). Das Freistellen nutzt das große Modell (abschaltbar im Profil) und räumt die Maske auf (Fusseln, Saum).
- **Outfits:** Collage mit Drag, Pinch und Drehen, Schnell-Modus, Live-Farbscore, Würfeln, „Vervollständige mein Outfit“, virtuelle Puppe, Export 1:1 / 9:16, Duplizieren.
- **Farben:** Farbkreis mit sechs Harmonien, Schrank-Analyse, Kombinier-Hilfe, Farbtyp-Check, Psychologie, Trendfarben, Kontrast- und Farbenblind-Prüfung.
- **Planung:** Wetter (Open-Meteo), Packliste/Kapselgarderobe, Anlass-Planer, Monatskalender mit Streak und Erfolgen, Wäsche-Tracker.
- **Saison & Rückblick:** Saison-Rotation mit Erinnerung (ein- und auslagern), Monats- und Jahresrückblick als Karten und teilbares Bild. Ausleih-Tracker mit Erinnerung nach 30 Tagen.
- **Einkauf:** Kaufberatung ohne KI (Passform, Doppelung, Preis pro Tragen, Budget; mit KI zusätzlich Marke und Stil), Paket-Planer für Sammelbestellungen (markieren, prüfen, als Bild zeigen), Lücken-Analyse mit Kombinationszähler, Wunschliste (passt zu / schon ähnlich), Kapsel-Challenge, Nachhaltigkeits-Score, Verkaufshelfer (Text, Preisvorschlag, Bild).
- **Inspiration & Lookbook:** Screenshots/Zwischenablage, Palette, Nachbauen aus dem eigenen Schrank, Stil-Profil, Lookbook (Magazin, Slideshow, PDF), Abstimmungsbild.
- **Wissen (offline):** Lexikon, Pflege (Waschsymbole, Flecken, Lagerung), Proportions-Lernkarten, Stil-Quiz, tägliche Challenge.
- **KI (optional, eigener Key):** Foto-Analyse (auch beim Massen-Import), Stylist-Chat, Look aus Text, Outfit-Bewertung, Foto-Feedback, KI-Nachbau und Stil-Erkennung für Inspirationen, Kaufberatung, Verkaufstext, Pflegefragen. Key und Puppenfoto sind nicht in der Sicherung.

## Bewusst nicht enthalten
- **Morgen-Benachrichtigung:** Web-Apps können sie nicht zuverlässig zustellen.
- **Pull-to-Refresh:** unnötig, alle Listen aktualisieren sich live.
- **Kein ZIP-Export:** Die Sicherung ist eine JSON-Datei (Fotos als Data-URL), sie braucht keine zusätzliche Bibliothek.

## Qualität
`npm test` (27 Tests: Farblogik, Outfit-Logik, Planer, Einkauf, Streaks, KI-Auswertung). Gemessen mit 510 Teilen: Start 0,4 s, Suche 75 ms, Kombinationszähler 0,2 s, Offline-Start funktioniert.
