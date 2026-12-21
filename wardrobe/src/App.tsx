import { useEffect } from 'react'
import { HashRouter, NavLink, Route, Routes, Navigate } from 'react-router-dom'
import { purgeTrash } from './lib/db'
import { useSetting } from './lib/hooks'
import { haptic, setHapticsEnabled } from './lib/toast'
import { t } from './i18n/de'
import Closet from './pages/Closet'
import ItemPage from './pages/ItemPage'
import Outfits from './pages/Outfits'
import Builder from './pages/Builder'
import Planer from './pages/Planer'
import Stylist from './pages/Stylist'
import Inspiration from './pages/Inspiration'
import Colors from './pages/Colors'
import Profile from './pages/Profile'
import Onboarding from './pages/Onboarding'
import Kauf from './pages/Kauf'
import Scan from './pages/Scan'
import Saison from './pages/Saison'
import Paket from './pages/Paket'
import FotoEditor from './pages/FotoEditor'
import Rueckblick from './pages/Rueckblick'
import Waesche from './pages/Waesche'
import Kalender from './pages/Kalender'
import Lookbook from './pages/Lookbook'
import Wissen from './pages/Wissen'
import { Toasts } from './components/ui'

const TABS: [string, string, string][] = [
  ['/', t.tabs.closet, 'M8 3 3 7l3 3 2-1v12h8V9l2 1 3-3-5-4a4 4 0 0 1-8 0Z'],
  ['/outfits', t.tabs.outfits, 'M4 5h7v7H4zM13 5h7v4h-7zM13 11h7v8h-7zM4 14h7v5H4z'],
  ['/inspiration', t.tabs.inspo, 'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z'],
  ['/farben', t.tabs.colors, 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a4 4 0 0 0 4-4c0-5-4-9.5-9-9.5Z'],
  ['/profil', t.tabs.profile, 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 8c0-4 3.5-6 8-6s8 2 8 6'],
]

export default function App() {
  const [theme] = useSetting<string>('theme', 'light')
  const [fs] = useSetting<number>('fontSize', 16)
  const [hap] = useSetting('haptics', true)
  useEffect(() => setHapticsEnabled(hap), [hap])
  const [done, , loaded] = useSetting<boolean>('onboarded', false)
  useEffect(() => { void purgeTrash() }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.setProperty('--fs', fs + 'px')
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#141412' : '#f6f2ea')
  }, [theme, fs])
  if (!loaded) return null
  return (
    <HashRouter>
      {!done ? <Onboarding /> : (
        <>
          <Routes>
            <Route path="/" element={<Closet />} />
            <Route path="/item/:id" element={<ItemPage />} />
            <Route path="/outfits" element={<Outfits />} />
            <Route path="/scan" element={<Scan />} />
            <Route path="/foto/:id" element={<FotoEditor />} />
            <Route path="/paket" element={<Paket />} />
            <Route path="/saison" element={<Saison />} />
            <Route path="/rueckblick" element={<Rueckblick />} />
            <Route path="/kauf" element={<Kauf />} />
            <Route path="/waesche" element={<Waesche />} />
            <Route path="/kalender" element={<Kalender />} />
            <Route path="/lookbook" element={<Lookbook />} />
            <Route path="/wissen" element={<Wissen />} />
            <Route path="/stylist" element={<Stylist />} />
            <Route path="/planer" element={<Planer />} />
            <Route path="/outfit/:id" element={<Builder />} />
            <Route path="/inspiration" element={<Inspiration />} />
            <Route path="/farben" element={<Colors />} />
            <Route path="/profil" element={<Profile />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
          <Toasts />
          <nav aria-label="Hauptnavigation" className="fixed bottom-0 inset-x-0 z-40 px-3 pb-[max(.6rem,env(safe-area-inset-bottom))] pointer-events-none">
            <ul className="flex max-w-md mx-auto rounded-full border border-line bg-card/85 backdrop-blur-xl p-1.5 pointer-events-auto" style={{ boxShadow: 'var(--shadow)' }}>
              {TABS.map(([to, label, d]) => (
                <li key={to} className="flex-1">
                  <NavLink to={to} end={to === '/'} onClick={() => haptic(6)} className={({ isActive }) => `flex flex-col items-center justify-center gap-0.5 min-h-12 rounded-full text-[10px] tracking-wide transition-all duration-200 ${isActive ? 'bg-fg text-bg font-semibold' : 'text-muted'}`}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={d} /></svg>{label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </>
      )}
    </HashRouter>
  )
}
