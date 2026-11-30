# Portal-Labor

Physikbasierter Portal-Simulator (Three.js + Rapier, Vite + TypeScript) aus der Vogelperspektive.

```bash
cd portal
npm install
npm run dev        # zeigt Local- und Network-Adresse; Network-Adresse am iPad/Handy im selben WLAN öffnen
npm run build      # Produktions-Build nach portal/dist
```

## Steuerung (Stand Meilenstein 2)
- Werkzeugleiste unten: **Greifen**, **Spawnen** (Objekt in der Leiste darüber wählen), **Löschen**
- Greifen: Objekt ziehen = an Feder halten (hebt 1,5 m an), loslassen = werfen; Mausrad beim Halten = Höhe
- Greifen auf Bauteil (Rampe/Schräge/Block): ziehen = verschieben, kurz tippen = 45° drehen
- Doppeltipp auf Würfel/Kugel = Kamera folgt (Verschieben oder Esc beendet)
- Oben rechts: Pause (Leertaste), Reset (`R`), isometrisch (`O`)
- Kamera PC: Ziehen auf leerer Fläche = Orbit, Rechts-/Mittel-Drag = Orbit, Shift-Ziehen = Pan, Rad = Zoom
- Kamera Touch: 1 Finger auf leerer Fläche = Orbit, 2 Finger = Pan + Pinch-Zoom + Drehen
