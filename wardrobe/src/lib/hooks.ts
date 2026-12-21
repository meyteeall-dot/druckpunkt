import { useLiveQuery } from 'dexie-react-hooks'
import { db, setSetting } from './db'

/** Gibt [Wert, Setter, geladen] zurück; `geladen` ist false, bis IndexedDB geantwortet hat. */
export function useSetting<T>(key: string, def: T): [T, (v: T) => void, boolean] {
  const row = useLiveQuery(async () => ({ v: (await db.settings.get(key))?.value as T | undefined }), [key])
  return [row?.v ?? def, (v) => void setSetting(key, v), row !== undefined]
}
/** Aktive (nicht gelöschte) Teile. */
export const useItems = () => useLiveQuery(() => db.items.filter((i) => !i.deletedAt).toArray(), [])
