import { useState } from 'react'
import { t } from '../i18n/de'
import { Chips, Swatch } from '../components/ui'
import { setSetting } from '../lib/db'
import { loadDemo } from '../lib/demo'

const FAV = ['#111111', '#f8f8f6', '#d9c7a3', '#1b2a5c', '#6b6b2c', '#6e1423', '#d02a2a', '#f2a9bf', '#2f9e44', '#d4a21b', '#4f9be0', '#7a3fb0']

export default function Onboarding() {
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [styles, setStyles] = useState<string[]>([])
  const [tone, setTone] = useState<string[]>([])
  const [fav, setFav] = useState<string[]>([])
  const [demo, setDemo] = useState(true)
  const [busy, setBusy] = useState(false)
  const finish = async () => {
    setBusy(true)
    await Promise.all([setSetting('name', name), setSetting('styles', styles), setSetting('undertone', tone[0] ?? 'neutral'), setSetting('favColors', fav)])
    if (demo) await loadDemo()
    await setSetting('onboarded', true)
  }
  return (
    <main className="min-h-dvh px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-8 max-w-md mx-auto flex flex-col pop">
      <p className="label !text-accent">Wardrobe · {step + 1} / 3</p>
      <h1 className="h1 mb-8 text-[3rem]">{step === 0 ? t.onboarding.title : step === 1 ? t.onboarding.style : t.onboarding.tone}</h1>
      <div className="flex-1 space-y-6">
        {step === 0 && <label><span className="label">{t.onboarding.name}</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" /></label>}
        {step === 1 && <div className="flex flex-wrap gap-2">{t.styles.map((s) => <button key={s} className="chip" aria-pressed={styles.includes(s)} onClick={() => setStyles(styles.includes(s) ? styles.filter((x) => x !== s) : [...styles, s])}>{s}</button>)}</div>}
        {step === 2 && <>
          <div><span className="label">Unterton</span><Chips options={['warm', 'kalt', 'neutral']} value={tone} onChange={setTone} /></div>
          <div><span className="label">{t.onboarding.fav}</span>
            <div className="flex flex-wrap gap-3">{FAV.map((c) => <button key={c} aria-label={c} aria-pressed={fav.includes(c)} onClick={() => setFav(fav.includes(c) ? fav.filter((x) => x !== c) : [...fav, c])} className={`rounded-full p-1 border-2 min-h-0 ${fav.includes(c) ? 'border-fg' : 'border-transparent'}`}><Swatch hex={c} size={36} /></button>)}</div>
          </div>
          <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-5" checked={demo} onChange={(e) => setDemo(e.target.checked)} />{t.onboarding.demo}</label>
        </>}
      </div>
      <div className="flex gap-3 mt-8">
        {step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Zurück</button>}
        <button className="btn btn-primary flex-1" disabled={busy || (step === 0 && !name.trim())} onClick={() => (step < 2 ? setStep(step + 1) : void finish())}>{step < 2 ? 'Weiter' : busy ? 'Einen Moment …' : 'Los geht’s'}</button>
      </div>
    </main>
  )
}
