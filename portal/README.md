# Portal-Labor

Physikbasierter Portal-Simulator in der Seitenansicht: 2D-Physik (Rapier2D), dargestellt mit Three.js –
wahlweise flach (2D) oder mit Tiefe, Licht und echter Portal-Durchsicht (2,5D). Vite + TypeScript.

```bash
cd portal
npm install
npm run dev        # zeigt Local- und Network-Adresse; Network-Adresse am iPad/Handy im selben WLAN öffnen
npm run build      # Produktions-Build nach portal/dist
npm run check      # Selbsttest: Portal-Mathematik und Platzprüfung
```

## Steuerung
- Werkzeugleiste unten: **Blau**, **Orange**, **Greifen**, **Spawnen** (Objekt darüber wählen), **Löschen**
- Portale: mit Blau/Orange nah an eine helle Wand, Decke oder Schräge tippen. PC: Linksklick (mit Greifen) = blau, Rechtsklick = orange
- Portal ziehen = verschieben (rastet am Rand nach innen, weicht dem anderen Portal aus); Löschen + Tipp = schließen
- Greifen: Objekt ziehen = an Feder halten, loslassen = werfen; gestrichelte Flugbahn zeigt die Landung, auch durch Portale
- Bauteile (Rampe/Schräge/Block): ziehen = verschieben, kurz tippen = 45° drehen; sie landen beim Spawnen auf der Fläche darunter
- Kamera: Ziehen auf leerer Fläche = verschieben, Mausrad/Pinch = Zoom zum Zeiger, Doppeltipp ins Leere = ganzer Raum
- Oben rechts: Pause (Leertaste), Reset (`R`), 2D ↔ 2,5D (Würfel-Symbol oder `V`), Einstellungen (Esc schließt)
- Einstellungen: Ansicht, Schwerkraft an/aus + Stärke, Zeitlupe, Rekursionstiefe der Durchsicht, Grafik Auto/Niedrig/Mittel/Hoch,
  Debug-Overlay, Geschwindigkeitsvektoren

## Aufbau
- `src/core` – Zustand, feste Physik-Schrittweite, Portal-Mathematik (geteilt von Physik und Durchsicht)
- `src/world` – Level (Segmente, Collider, Platzprüfung), Simulation (Teleport, Klone, Werkzeuge, Flugbahn), Kamera, Eingabe
- `src/render` – Renderer, Portal-Shader, rekursiver Durchblick-Renderer (2,5D), Qualitätsstufen, Debug
- `src/ui` – Liquid-Glass-Oberfläche (Werkzeugleiste, Einstellungs-Sheet, Hinweise)

## Installieren & offline
- Als App installierbar (Manifest + Service Worker): iPad/iPhone → Teilen → „Zum Home-Bildschirm“, Android/Chrome → „App installieren“
- Startet im Vollbild; nach dem ersten Besuch läuft alles offline (nur die Schrift der Wortmarke fällt dann auf eine Systemschrift zurück)
- Der Service Worker wird beim Build mit der exakten Dateiliste erzeugt (`vite.config.ts`), alte Versionen räumt er selbst ab

## Veröffentlichung (GitHub Pages)
`.github/workflows/pages.yml` baut bei jedem Push auf `main` und veröffentlicht Druckpunkt unter `/` und das Portal-Labor unter `/portal/`.
Einmalig: Repository → Settings → Pages → Source „GitHub Actions“. Für private Repositories setzt GitHub Pages einen bezahlten Plan voraus.
