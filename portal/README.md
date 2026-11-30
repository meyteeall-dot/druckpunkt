# Portal-Labor

Physikbasierter Portal-Simulator (Three.js + Rapier, Vite + TypeScript) aus der Vogelperspektive.

```bash
cd portal
npm install
npm run dev        # zeigt Local- und Network-Adresse; Network-Adresse am iPad/Handy im selben WLAN öffnen
npm run build      # Produktions-Build nach portal/dist
```

## Steuerung (Stand Meilenstein 7)
- Werkzeugleiste unten: **Blau**, **Orange**, **Greifen**, **Spawnen**, **Löschen**
- Portale: mit Blau/Orange auf eine weiße Fläche tippen. Am PC zusätzlich: Linksklick (mit Greifen) = blau, Rechtsklick = orange
- Deckenportal: bei aktivem Portalwerkzeug „Decke darüber“ wählen (oder Taste `C`) – der Tipp wird senkrecht an die Decke projiziert
- Portal ziehen = verschieben (rastet an Kanten nach innen, weicht dem anderen Portal aus); Löschen + Tipp auf Portal = schließen
- Objekte durchqueren Portale mit erhaltenem Impuls (Endgeschwindigkeit 30 m/s); Boden- + Deckenportal = Endlosfall
- Doppeltipp auf ein Portal (mit Greifen) = Kamera fliegt davor und blickt hindurch; Doppeltipp/Verschieben/Esc = zurück
- Greifen: Objekt ziehen = an Feder halten (hebt 1,5 m an), loslassen = werfen; Mausrad beim Halten = Höhe
- Beim Halten zeigt eine gestrichelte Linie die Flugbahn beim Loslassen – auch durch Portale, mit Landemarke
- Halb durchgesteckte Objekte erscheinen auf beiden Seiten; der herausragende Teil stößt dort physikalisch an
- Greifen auf Bauteil (Rampe/Schräge/Block): ziehen = verschieben, kurz tippen = 45° drehen
- Doppeltipp auf Würfel/Kugel = Kamera folgt (Verschieben oder Esc beendet)
- Oben rechts: Pause (Leertaste), Reset (`R`), isometrisch (`O`), Einstellungen (Regler-Symbol, Esc schließt)
- Einstellungen: Schwerkraft an/aus + Stärke, Zeitlupe, Rekursionstiefe, Grafik Auto/Niedrig/Mittel/Hoch, Debug-Overlay, Geschwindigkeitsvektoren
- Grafik „Auto“: Handy startet mittel, Tablet/PC hoch; unter 45 FPS (3 s gemessen) wird eine Stufe gesenkt
- Kamera PC: Ziehen auf leerer Fläche = Orbit, Rechts-/Mittel-Drag = Orbit, Shift-Ziehen = Pan, Rad = Zoom
- Kamera Touch: 1 Finger auf leerer Fläche = Orbit, 2 Finger = Pan + Pinch-Zoom + Drehen

### 2D-Modus (Einstellungen → Modus → 2D)
- Seitenansicht mit Rapier2D, gleiche Portal-Transformation wie 3D (core/portalMath, 2D-Rahmen)
- Portale: mit Blau/Orange nah an eine helle Wand/Decke/Schräge tippen (Rechtsklick = orange); Portal ziehen = verschieben
- Greifen/Werfen mit Flugbahn-Vorschau, Spawnen (Bauteile landen auf der Fläche darunter), Löschen
- Kamera: Ziehen auf leerer Fläche = Pan, Mausrad/Pinch = Zoom zum Zeiger, Doppeltipp ins Leere = ganzer Raum
- Wird erst beim ersten Umschalten geladen

`npm run check` prüft Portal-Mathematik und Platzprüfung.
