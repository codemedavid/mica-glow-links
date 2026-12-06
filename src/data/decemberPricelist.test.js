import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { products } from './products'
import { read, parseRows, parseRenames } from '../test/catalogueMigrations'

/**
 * Journey: As the shop owner, I want the GB mini 12/8 price list ("Updated
 * Pricelist 4") on the order calculator, so that customers can be quoted every
 * SKU on it under the code the sheet uses.
 *
 * Compared row by row against the catalogue on 2026-12-06, every per-vial price
 * already matches, so this file reprices nothing. What the sheet adds:
 *   - five new SKUs: four 5 mL skin booster serums (TRXGTTSB, NIASB, SNAP8SB,
 *     BBWHITESB, ₱2,880 a box of 10) and KPV30 (₱11,960 a box),
 *   - two code changes: Fuan GTT -> GTT FUAN and Purple GTT -> GTT PURPLE
 *     (same products, same prices; the sheet reorders the code words).
 */

const PATH = 'supabase/migrations/0012_sync_december_pricelist.sql'

/** The price list, transcribed. This list is the specification. */
const NEW_SKUS = [
  { code: 'TRXGTTSB', name: 'Tranexamic Acid+Glutathione Skin Booster Serum 5mL with silicone nozzle applicator', spec: '5mL /vial, 10 vials/kits', vial: 288, stock: 'unknown' },
  { code: 'NIASB', name: 'Niacinamide Skin Booster Serum 5mL with silicone nozzle applicator', spec: '5mL /vial, 10 vials/kits', vial: 288, stock: 'unknown' },
  { code: 'SNAP8SB', name: 'Snap-8 Skin Booster Serum 5mL with silicone nozzle applicator', spec: '5mL /vial, 10 vials/kits', vial: 288, stock: 'unknown' },
  { code: 'BBWHITESB', name: 'BB White Serum 5mL with silicone nozzle applicator', spec: '5mL /vial, 10 vials/kits', vial: 288, stock: 'unknown' },
  { code: 'KPV30', name: 'KPV 30mg', spec: '30 mg/vial, 10 vials/kits', vial: 1196, stock: 'unknown' },
]

const RENAMES = [
  ['Fuan GTT', 'GTT FUAN'],
  ['Purple GTT', 'GTT PURPLE'],
]

const sql = read(PATH)
const bundled = new Map(products.map((p) => [p.code, p]))

describe('December price list migration', () => {
  it('exists, so the changes reach the live catalogue and not just the fallback', () => {
    expect(existsSync(PATH)).toBe(true)
  })

  it('inserts exactly the new SKUs, so no price the owner set from the admin is reverted', () => {
    const rows = Object.fromEntries(parseRows(sql))
    const expected = Object.fromEntries(NEW_SKUS.map(({ code, ...row }) => [code, row]))

    expect(rows).toEqual(expected)
  })

  it('upserts, so a re-run corrects a mistyped row rather than skipping it', () => {
    expect(sql).toMatch(/on conflict\s*\(code\)\s*do update/i)
    expect(sql).toMatch(/updated_at\s*=\s*now\(\)/i)
  })

  it('renames the two glutathione codes in place, so their admin edits carry over', () => {
    expect(parseRenames(sql)).toEqual(RENAMES)
  })

  it('guards each rename so a re-run, or an existing new code, is a no-op', () => {
    for (const [, to] of RENAMES) {
      expect(sql).toMatch(new RegExp(`not exists \\(select 1 from public\\.products where code = '${to}'\\)`))
    }
  })
})

describe('December price list — bundled fallback', () => {
  it.each(NEW_SKUS)('carries $code at the sheet price', (sku) => {
    expect(bundled.get(sku.code)).toEqual(sku)
  })

  it.each(RENAMES)('answers to the sheet code instead of %s', (from, to) => {
    expect(bundled.has(from)).toBe(false)
    expect(bundled.has(to)).toBe(true)
  })

  it('keeps both glutathiones at their sheet prices after the rename', () => {
    expect(bundled.get('GTT FUAN')?.vial).toBe(617.5)
    expect(bundled.get('GTT PURPLE')?.vial).toBe(455)
  })
})

/**
 * Journey: As the shop owner, I want the two glutathiones listed under the
 * sheet's names, so a customer can tell FUAN from PURPLE without the code.
 */
describe('Glutathione display names (migration 0013)', () => {
  const NAMES = [
    ['GTT FUAN', 'FUAN - Glutathione 1500mg'],
    ['GTT PURPLE', 'PURPLE - Glutathione 1500mg'],
  ]
  const nameSql = read('supabase/migrations/0013_rename_glutathione_names.sql')

  it.each(NAMES)('names %s "%s" in the migration, scoped to that code', (code, name) => {
    expect(nameSql).toMatch(new RegExp(`set name = '${name}'[^;]*where code = '${code}'`))
  })

  it.each(NAMES)('names %s "%s" in the bundled fallback', (code, name) => {
    expect(bundled.get(code)?.name).toBe(name)
  })
})
