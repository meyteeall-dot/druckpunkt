import { describe, expect, it } from 'vitest'
import { estimateTokens, parseItemJson, parseOutfitIds } from './ai'

describe('ai', () => {
  it('Item-JSON: gültige Werte übernehmen, ungültige verwerfen, Text drumherum ok', () => {
    const r = parseItemJson('Klar!\n```json\n{"name":"Blaue Chino","category":"hose","pattern":"Streifenmuster","seasons":["Sommer","Regenzeit"],"fit":"slim","occasions":[]}\n```')
    expect(r).toEqual({ name: 'Blaue Chino', category: 'Hose', fit: 'slim', seasons: ['Sommer'] })
  })
  it('Item-JSON: Müll ergibt undefined', () => { expect(parseItemJson('kein json')).toBeUndefined(); expect(parseItemJson('{kaputt')).toBeUndefined() })
  it('OUTFIT-Zeile: nur existierende Ids, ohne Duplikate', () => {
    const v = new Set([1, 2, 3])
    expect(parseOutfitIds('Vorschlag…\nOUTFIT: 3, 1, 99, 3', v)).toEqual([3, 1])
    expect(parseOutfitIds('nichts', v)).toEqual([])
  })
  it('Token-Schätzung zählt Bilder', () => {
    const base = estimateTokens('abcd', [{ role: 'user', content: 'abcdefgh' }])
    expect(base).toBe(3)
    expect(estimateTokens('', [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: '' } }] }])).toBe(1000)
  })
})
