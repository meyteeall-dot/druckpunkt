# Portal-Labor

Physikbasierter Portal-Simulator (Three.js + Rapier, Vite + TypeScript) aus der Vogelperspektive.

```bash
cd portal
npm install
npm run dev        # zeigt Local- und Network-Adresse; Network-Adresse am iPad/Handy im selben WLAN öffnen
npm run build      # Produktions-Build nach portal/dist
```

## Steuerung (Stand Meilenstein 1)
- PC: Ziehen (links/rechts/Mitte) = Orbit, Shift-Ziehen = Pan, Mausrad/Trackpad-Pinch = Zoom, `O` = isometrisch
- Touch: 1 Finger = Orbit, 2 Finger = Pan + Pinch-Zoom + Drehen
