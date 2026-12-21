import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AREAS } from '../i18n/de'
import { Chips } from '../components/ui'
import { addPhotoItem } from '../lib/addItem'
import { guessArea, subjectBox, type Box } from '../lib/crop'
import { frameDiff, initialScan, stepScan, STABLE_NEEDED } from '../lib/scan'
import { useAiReady, useSetting } from '../lib/hooks'
import { haptic, toast } from '../lib/toast'

interface Shot { key: number; url: string; state: 'work' | 'ok' | 'fail' }
const beep = () => { try { const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.value = 0.07; o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.08) } catch { /* Ton ist optional */ } }

export default function Scan() {
  const nav = useNavigate(); const aiReady = useAiReady(); const [aiImport, setAiImport] = useSetting('aiImport', false)
  const [sp] = useSearchParams(); const [area, setArea] = useState<string[]>([sp.get('bereich') ?? 'Auto']); const areaRef = useRef(area); areaRef.current = area; const guess = useRef<'Kleidung' | 'Schuhe' | 'Schmuck'>('Kleidung'); const [seen, setSeen] = useState('')
  const eff = () => (areaRef.current[0] === 'Auto' ? guess.current : areaRef.current[0])
  const video = useRef<HTMLVideoElement>(null); const work = useRef(document.createElement('canvas'))
  const [err, setErr] = useState<string>(); const [auto, setAuto] = useState(true); const [prog, setProg] = useState(0); const [armed, setArmed] = useState(true)
  const [box, setBox] = useState<(Box & { W: number; H: number }) | undefined>(); const [flash, setFlash] = useState(0); const [shots, setShots] = useState<Shot[]>([])
  const st = useRef(initialScan()); const prev = useRef<Uint8ClampedArray | undefined>(undefined); const last = useRef<Uint8ClampedArray | undefined>(undefined)
  const queue = useRef<Promise<unknown>>(Promise.resolve()); const n = useRef(0); const autoRef = useRef(auto); autoRef.current = auto
  const okCount = useRef(0); const aiImportRef = useRef(aiImport); aiImportRef.current = aiImport

  useEffect(() => { // Kamera starten, beim Verlassen sicher freigeben
    let stream: MediaStream | undefined; let dead = false
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false })
      .then((s) => { if (dead) return s.getTracks().forEach((t) => t.stop()); stream = s; if (video.current) { video.current.srcObject = s; void video.current.play() } })
      .catch((e: Error) => setErr(e.name === 'NotAllowedError' ? 'Kamerazugriff verweigert. Erlaube die Kamera in den Browser-Einstellungen oder nutze im Schrank „Galerie“.' : 'Keine Kamera gefunden oder sie wird gerade von einer anderen App genutzt.'))
    if (!navigator.mediaDevices?.getUserMedia) setErr('Dieser Browser erlaubt keinen Kamerazugriff (HTTPS nötig).')
    return () => { dead = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [])

  const sample = useCallback(() => {
    const v = video.current; if (!v?.videoWidth) return
    const W = 72, H = Math.max(1, Math.round((W * v.videoHeight) / v.videoWidth)), c = work.current; c.width = W; c.height = H
    const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(v, 0, 0, W, H)
    return { px: x.getImageData(0, 0, W, H).data, W, H }
  }, [])

  const shoot = useCallback(() => {
    const v = video.current; if (!v?.videoWidth) return
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d')!.drawImage(v, 0, 0)
    last.current = sample()?.px; haptic(30); beep(); setFlash((f) => f + 1)
    c.toBlob((blob) => {
      if (!blob) return
      const cat = eff() === 'Schmuck' ? 'Schmuck' : eff() === 'Schuhe' ? 'Schuhe' : undefined; const key = ++n.current; setShots((s) => [...s, { key, url: URL.createObjectURL(blob), state: 'work' }])
      // Verarbeitung läuft im Hintergrund, der Scanner ist sofort wieder bereit
      queue.current = queue.current.then(async () => {
        try { await addPhotoItem(blob, { rmBg: true, ai: aiImportRef.current && aiReady, category: cat }); okCount.current++; setShots((s) => s.map((x) => (x.key === key ? { ...x, state: 'ok' } : x))) }
        catch { setShots((s) => s.map((x) => (x.key === key ? { ...x, state: 'fail' } : x))) }
      })
    }, 'image/jpeg', 0.92)
  }, [sample, aiReady])

  useEffect(() => { // Erkennungsschleife
    const t = setInterval(() => {
      const f = sample(); if (!f) return
      const { px, W, H } = f
      const diff = prev.current?.length === px.length ? frameDiff(prev.current, px) : 99; prev.current = px
      const b = subjectBox(px, W, H, 'corner'); setBox(b && { ...b, W, H }); if (b) { guess.current = guessArea(b, W, H); setSeen(guess.current) }
      if (!autoRef.current) return setProg(0)
      const since = last.current?.length === px.length ? frameDiff(last.current, px) : 99
      const r = stepScan(st.current, { diff, coverage: b ? (b.w * b.h) / (W * H) : undefined, since, minCover: areaRef.current[0] === 'Schmuck' ? 0.01 : areaRef.current[0] === 'Auto' ? 0.02 : undefined })
      st.current = r.state; setProg(r.state.armed ? r.state.stable / STABLE_NEEDED : 0); setArmed(r.state.armed)
      if (r.capture) shoot()
    }, 150)
    return () => clearInterval(t)
  }, [sample, shoot])

  const done = async () => { nav('/'); await queue.current; toast(`${okCount.current} Teile gespeichert`) }
  const hint = err ?? (!auto ? 'Auto-Scan aus: tippe den Auslöser.' : !armed ? 'Gespeichert ✓ Nimm das Teil weg und halte das nächste ins Bild.' : box ? `Halte ruhig … erkannt: ${area[0] === 'Auto' ? seen : area[0]}` : area[0] === 'Schmuck' ? 'Lege das Schmuckstück nah ans Bild, vor einen ruhigen Hintergrund.' : 'Halte ein Teil vor einen ruhigen, einfarbigen Hintergrund.')

  return (
    <div className="fixed inset-0 z-[70] bg-black text-white flex flex-col" role="dialog" aria-label="Auto-Scan">
      <div className="relative flex-1 min-h-0 grid place-items-center overflow-hidden">
        <video ref={video} playsInline muted autoPlay className="max-h-full max-w-full" />
        {box && (<div aria-hidden className={`absolute border-2 rounded-xl transition-colors ${armed ? 'border-[var(--accent)]' : 'border-white/30'}`}
          style={{ left: `${(box.x / box.W) * 100}%`, top: `${(box.y / box.H) * 100}%`, width: `${(box.w / box.W) * 100}%`, height: `${(box.h / box.H) * 100}%` }} />)}
        {!!flash && <div key={flash} aria-hidden className="absolute inset-0 bg-white pointer-events-none" style={{ animation: 'flash .35s ease-out forwards' }} />}
        <style>{'@keyframes flash{from{opacity:.85}to{opacity:0}}'}</style>
        <p role="status" aria-live="polite" className="absolute top-[max(1rem,env(safe-area-inset-top))] inset-x-4 text-center text-sm rounded-full bg-black/55 backdrop-blur px-4 py-2 mx-auto w-fit max-w-full">{hint}</p>
      </div>
      <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-black">
        <div className="mb-3 flex items-center gap-2"><div className="flex-1 min-w-0 scan-chips"><Chips options={['Auto', ...AREAS]} value={area} onChange={(v) => v[0] && setArea(v)} /></div>
          {aiReady && <button className="chip !bg-white/10 !text-white !border-white/20" aria-pressed={aiImport} onClick={() => setAiImport(!aiImport)} title="KI erkennt Material, Muster und mehr">✦ KI-Tags</button>}</div>
        <ul className="flex gap-2 overflow-x-auto noscroll mb-3 min-h-14" aria-label="Gescannte Teile">
          {shots.map((s) => (<li key={s.key} className="relative shrink-0"><img src={s.url} alt="" className="size-14 object-cover rounded-xl" />
            <span className="absolute inset-0 rounded-xl grid place-items-center text-lg bg-black/45">{s.state === 'work' ? '…' : s.state === 'ok' ? '✓' : '!'}</span></li>))}
        </ul>
        <div className="flex items-center justify-between gap-3">
          <button className="btn !bg-white/10 !text-white !border-white/20" aria-pressed={auto} onClick={() => { setAuto(!auto); st.current = initialScan() }}>{auto ? 'Auto an' : 'Auto aus'}</button>
          <button aria-label="Jetzt auslösen" onClick={shoot} className="relative size-[76px] rounded-full grid place-items-center active:scale-95 transition" style={{ background: `conic-gradient(var(--accent) ${prog * 360}deg, #ffffff33 0)` }}>
            <span className="size-[64px] rounded-full bg-white" /></button>
          <button className="btn btn-primary !bg-white !text-black" onClick={() => void done()}>Fertig{shots.length ? ` (${shots.length})` : ''}</button>
        </div>
      </div>
    </div>
  )
}
