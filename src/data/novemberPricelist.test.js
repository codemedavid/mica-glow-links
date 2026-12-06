import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { products } from './products'
import { read, parseRows, parseRenames, parseSpecFixes } from '../test/catalogueMigrations'

/**
 * Journey: As the shop owner, I want the GB 11/13 price list on the order
 * calculator, so that customers can be quoted every SKU on it under the code
 * the sheet uses.
 *
 * Compared against the live products table on 2026-11-13, every per-vial price
 * on the sheet already matched, so this file reprices nothing. What the sheet
 * adds:
 *   - five new SKUs: DHX5 and DHX10 (Dihexa vials), CBL514 (CBL-514 20mg),
 *     Purple GTT (MICAGLW Purple glutathione) and ASMPUR (purple algae sponge),
 *   - three code changes, SM55 -> SM5, LB -> LB10 and GTT -> Fuan GTT (same
 *     product, same price; the sheet now splits glutathione into two codes),
 *   - packaging corrections: SG15 is a 56.7 g tube, and the algae sponge
 *     microneedles are 5 pairs a box (box 950 = 5 x 190).
 *
 * RP226 is already live (added from the admin page) but was missing from the
 * migrations and the fallback; 0011 backfills it with DO NOTHING so the live
 * row the owner manages is left exactly as it is.
 */

const PATH = 'supabase/migrations/0011_sync_november_13_pricelist.sql'

/** The price list, transcribed. This list is the specification. */
const NEW_SKUS = [
  { code: 'DHX5', name: 'Dihexa 5mg', spec: '5mg, 10 vials', vial: 478.8, stock: 'out' },
  { code: 'DHX10', name: 'Dihexa 10mg', spec: '10mg, 10 vials', vial: 718.2, stock: 'in' },
  { code: 'CBL514', name: 'CBL-514 20mg', spec: '20mg per vial, 10 vials', vial: 1300, stock: 'low' },
  { code: 'Purple GTT', name: 'MICAGLW PURPLE GTT', spec: '1500 mg/vial, 10 vials/kits', vial: 455, stock: 'unknown' },
  { code: 'ASMPUR', name: 'Purple Algae Microneedle', spec: '5 pairs for a box or Pair of 5mL', vial: 310, stock: 'unknown' },
]

/** Live already; inserted only where missing, never overwritten. */
const BACKFILL = [
  { code: 'RP226', name: 'Relaxation PM Blend', spec: null, vial: 755, stock: 'in' },
]

const RENAMES = [
  ['SM55', 'SM5'],
  ['LB', 'LB10'],
  ['GTT', 'Fuan GTT'],
]

const ALGAE = ['ASMB', 'ASMBE', 'ASMBN', 'ASMG', 'ASMPNK', 'ASMW', 'ASMBLK']
const SPEC_FIXES = [
  ['SG15', '56.7grams tube'],
  ...ALGAE.map((code) => [code, '5 pairs for a box or Pair of 5mL']),
]

/** Added to the live table by 0007 and 0008 but missing from the fallback. */
const MISSING_FROM_FALLBACK = ['ELORA', 'BRENI', 'TSM20', 'KPV20', 'VRX-0075', 'KLOTHO']

/** Codes a later sheet changed again (migration 0012); the bundle follows the latest sheet. */
const LATER_CODE = { 'Fuan GTT': 'GTT FUAN', 'Purple GTT': 'GTT PURPLE' }
const latest = (code) => LATER_CODE[code] ?? code
/** Names the owner changed afterwards (migration 0013). */
const LATER_NAME = { 'Purple GTT': 'PURPLE - Glutathione 1500mg' }

const sql = read(PATH)
const bundled = new Map(products.map((p) => [p.code, p]))

describe('November 13 price list migration', () => {
  it('exists, so the changes reach the live catalogue and not just the fallback', () => {
    expect(existsSync(PATH)).toBe(true)
  })

  it('inserts exactly the new SKUs and the backfill, so no price the owner set from the admin is reverted', () => {
    const rows = Object.fromEntries(parseRows(sql))
    const expected = Object.fromEntries([...NEW_SKUS, ...BACKFILL].map(({ code, ...row }) => [code, row]))

    expect(rows).toEqual(expected)
  })

  it('backfills RP226 with DO NOTHING, so the live row the owner manages is untouched', () => {
    const doNothing = sql.match(/insert into public\.products[^;]*on conflict\s*\(code\)\s*do nothing\s*;/i)?.[0] ?? ''

    expect(parseRows(doNothing).map(([code]) => code)).toEqual(BACKFILL.map((r) => r.code))
  })

  it('upserts, so a re-run corrects a mistyped row rather than skipping it', () => {
    expect(sql).toMatch(/on conflict\s*\(code\)\s*do update/i)
    expect(sql).toMatch(/updated_at\s*=\s*now\(\)/i)
  })

  it('renames SM55, LB and GTT in place, so their admin edits carry over', () => {
    expect(parseRenames(sql)).toEqual(RENAMES)
  })

  it('guards each rename so a re-run, or an existing new code, is a no-op', () => {
    for (const [, to] of RENAMES) {
      expect(sql).toMatch(new RegExp(`not exists \\(select 1 from public\\.products where code = '${to}'\\)`))
    }
  })

  it('corrects the SG15 and algae sponge packaging lines', () => {
    expect(parseSpecFixes(sql)).toEqual(SPEC_FIXES)
  })
})

describe('November 13 price list — bundled fallback', () => {
  it.each([...NEW_SKUS, ...BACKFILL])('carries $code at the sheet price', (sku) => {
    expect(bundled.get(latest(sku.code))).toEqual({ ...sku, code: latest(sku.code), name: LATER_NAME[sku.code] ?? sku.name })
  })

  it.each(RENAMES)('answers to the sheet code instead of %s', (from, to) => {
    expect(bundled.has(from)).toBe(false)
    expect(bundled.has(latest(to))).toBe(true)
  })

  it('answers to NBG60 rather than the old "NBG60 mm", matching the live table', () => {
    expect(bundled.has('NBG60 mm')).toBe(false)
    expect(bundled.get('NBG60')?.vial).toBe(549)
  })

  it.each(SPEC_FIXES)('describes %s as "%s"', (code, spec) => {
    expect(bundled.get(code)?.spec).toBe(spec)
  })

  it('carries the SKUs added to the live table since September', () => {
    const missing = MISSING_FROM_FALLBACK.filter((code) => !bundled.has(code))

    expect(missing).toEqual([])
  })
})
