import { useSyncExternalStore } from 'react'

export interface ToastMsg { id: number; text: string; undo?: () => void }
let list: ToastMsg[] = []; const subs = new Set<() => void>(); let n = 0
const emit = () => subs.forEach((f) => f())

/** Zeigt kurz eine Meldung; mit `undo` erscheint ein „Rückgängig“-Knopf (6 s). */
export function toast(text: string, undo?: () => void) {
  const m = { id: ++n, text, undo }; list = [...list, m]; emit()
  setTimeout(() => dismiss(m.id), undo ? 6000 : 3000)
}
export const dismiss = (id: number) => { list = list.filter((m) => m.id !== id); emit() }
export const useToasts = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => list)

/** Kurzes Vibrieren, wo das Gerät es kann (Android). */
let hapticsOn = true
export const setHapticsEnabled = (v: boolean) => { hapticsOn = v }
export const haptic = (ms = 10) => { try { if (hapticsOn) navigator.vibrate?.(ms) } catch { /* ignorieren */ } }
