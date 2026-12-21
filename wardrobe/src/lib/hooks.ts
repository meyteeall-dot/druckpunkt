import { useLiveQuery } from 'dexie-react-hooks'
import { db, setSetting } from './db'
import { t } from '../i18n/de'

/** Gibt [Wert, Setter, geladen] zurück; `geladen` ist false, bis IndexedDB geantwortet hat. */
export function useSetting<T>(key: string, def: T): [T, (v: T) => void, boolean] {
  const row = useLiveQuery(async () => ({ v: (await db.settings.get(key))?.value as T | undefined }), [key])
  return [row?.v ?? def, (v) => void setSetting(key, v), row !== undefined]
}
/** Aktive (nicht gelöschte) Teile. */
export const useItems = () => useLiveQuery(() => db.items.filter((i) => !i.deletedAt).toArray(), [])
/** KI nur mit Key UND Einwilligung. */
export function useAiReady() {
  const [k] = useSetting('apiKey', ''); const [c] = useSetting('aiConsent', false)
  return !!k && c
}
/** Standard-Kategorien plus eigene (Profil → Kategorien). */
export const useCategories = () => useSetting<string[]>('categories', [...t.categories])[0]
export const useCalendar = () => useLiveQuery(() => db.calendar.toArray(), [])
