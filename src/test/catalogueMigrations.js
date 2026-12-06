import { readFileSync, existsSync } from 'node:fs'

/**
 * Replays the catalogue migrations the way Postgres applies them, so tests can
 * ask "what does the products table end up holding?" without a database.
 *
 * Understands the three statement shapes the catalogue migrations use:
 *   1. insert ... values ('CODE', 'name', spec, price, 'stock', category) ... on conflict do update
 *   2. update public.products set code = 'NEW' ... where code = 'OLD'       (rename)
 *   3. update public.products set spec = '...' ... where code = 'X' | in (...)  (spec fix)
 * Later files win on a shared code, exactly as their upserts do.
 */

const ROW =
  /^\s*\('((?:[^']|'')*)',\s*'((?:[^']|'')*)',\s*(null|'(?:[^']|'')*'),\s*([\d.]+),\s*'(in|low|out|unknown)'\s*(?:,[^)]*)?\)/gm
const RENAME =
  /update\s+public\.products\s+set\s+code\s*=\s*'((?:[^']|'')*)'[^;]*?where\s+code\s*=\s*'((?:[^']|'')*)'/gi
const SPEC_FIX =
  /update\s+public\.products\s+set\s+spec\s*=\s*'((?:[^']|'')*)'[^;]*?where\s+code\s*(?:=\s*'((?:[^']|'')*)'|in\s*\(([^)]*)\))/gi

const unescape = (v) => v.replace(/''/g, "'")
const unquote = (v) => (v === 'null' ? null : unescape(v.slice(1, -1)))

export const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '')

/** Rows inserted by one migration, as [code, row] pairs. */
export const parseRows = (sql) =>
  [...sql.matchAll(ROW)].map((m) => [
    unescape(m[1]),
    { name: unescape(m[2]), spec: unquote(m[3]), vial: Number(m[4]), stock: m[5] },
  ])

/** Code renames in one migration, as [oldCode, newCode] pairs. */
export const parseRenames = (sql) =>
  [...sql.matchAll(RENAME)].map((m) => [unescape(m[2]), unescape(m[1])])

/** Spec corrections in one migration, as [code, spec] pairs. */
export const parseSpecFixes = (sql) =>
  [...sql.matchAll(SPEC_FIX)].flatMap((m) => {
    const spec = unescape(m[1])
    const codes = m[2] != null
      ? [unescape(m[2])]
      : [...m[3].matchAll(/'((?:[^']|'')*)'/g)].map((c) => unescape(c[1]))
    return codes.map((code) => [code, spec])
  })

/** @returns {Map<string, {name: string, spec: string|null, vial: number, stock: string}>} */
export function replayCatalogue(files) {
  return files.map(read).reduce((table, sql) => {
    const inserted = new Map([...table, ...parseRows(sql)])

    const renamed = parseRenames(sql).reduce((acc, [from, to]) => {
      if (!acc.has(from) || acc.has(to)) return acc
      return new Map([...acc].map(([code, row]) => [code === from ? to : code, row]))
    }, inserted)

    return parseSpecFixes(sql).reduce(
      (acc, [code, spec]) => (acc.has(code) ? new Map(acc).set(code, { ...acc.get(code), spec }) : acc),
      renamed
    )
  }, new Map())
}
