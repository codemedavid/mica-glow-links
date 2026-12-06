-- Sync: the GB 11/13 Updated Pricelist ("Mica - Pricelist 8_25_25", Updated
-- Pricelist tab, exported 2026-11-13).
--
-- Compared row by row against the live products table on 2026-11-13: every
-- per-vial price on the sheet already matches, so nothing here reprices an
-- existing row. Scoped to the codes below, like 0006-0008, so no price the
-- owner has edited from the admin page can be reverted by this file.
--
-- What changes:
--   * New: DHX5 (Dihexa 5mg), DHX10 (Dihexa 10mg), CBL514 (CBL-514 20mg),
--     Purple GTT (MICAGLW Purple glutathione) and ASMPUR (purple algae sponge
--     microneedles). vial_price is the sheet's "Per vial cost" column (box / 10).
--     For Purple GTT the box column (4,550) is taken over the stale $95 USD
--     cell. stock follows the Mindanao/GLIA on-hand column (dated 10/23/26):
--     OUT -> 'out', ONHAND -> 'in', LOW STOCK -> 'low', blank -> 'unknown'.
--   * Renamed: SM55 -> SM5, LB -> LB10 and GTT -> Fuan GTT, the codes the
--     sheet now uses for the same product at the same price (the sheet splits
--     glutathione into Fuan GTT and the new Purple GTT). Renamed in place so
--     the admin's price and stock edits carry over.
--   * Backfill: RP226 (Relaxation PM Blend) is already live -- the owner added
--     it from the admin page -- but no migration carried it. Inserted with DO
--     NOTHING, so the live row keeps whatever the owner has set; this only
--     matters for a fresh database.
--   * Spec: SG15 is a 56.7 g tube (was 50.7), and the algae sponge
--     microneedles are 5 pairs a box (box 950 = 5 x 190), not 10.
--
-- Left out on purpose:
--   * NS10 -- the sheet still reads 275, the 5-ampoule pack price; the
--     per-ampoule 55 stays (owner confirmed 2026-08-05).
--   * FR5 -- the sheet shows OUT OF STOCK in place of a price, so there is no
--     new number to take.
--   * GHKHM -- already on the site as 'GHK-CU hydrogel mask', added from the
--     admin page; inserting the sheet code would list it twice.
--   * SM2 and 332 (SLU-PP-332) -- no longer on the sheet, but removing a
--     product is the owner's call, from the admin page.
--   * The Niimbot printers -- group-buy hardware with no per-vial price.
--   * Stock on existing rows -- set from the admin page.
--
-- Apply with `supabase db push`, or paste into Dashboard -> SQL Editor -> Run.

begin;

insert into public.products (code, name, spec, vial_price, stock, category) values
  ('DHX5', 'Dihexa 5mg', '5mg, 10 vials', 478.8, 'out', 'Peptides'),
  ('DHX10', 'Dihexa 10mg', '10mg, 10 vials', 718.2, 'in', 'Peptides'),
  ('CBL514', 'CBL-514 20mg', '20mg per vial, 10 vials', 1300, 'low', 'Peptides'),
  ('Purple GTT', 'MICAGLW PURPLE GTT', '1500 mg/vial, 10 vials/kits', 455, 'unknown', 'Peptides'),
  ('ASMPUR', 'Purple Algae Microneedle', '5 pairs for a box or Pair of 5mL', 310, 'unknown', 'Peptides')
on conflict (code) do update set
  name       = excluded.name,
  spec       = excluded.spec,
  vial_price = excluded.vial_price,
  stock      = excluded.stock,
  updated_at = now();

insert into public.products (code, name, spec, vial_price, stock, category) values
  ('RP226', 'Relaxation PM Blend', null, 755, 'in', 'Peptides')
on conflict (code) do nothing;

-- Guarded so a re-run, or a database where the new code already exists, is a
-- no-op.
update public.products
set code = 'SM5', updated_at = now()
where code = 'SM55'
  and not exists (select 1 from public.products where code = 'SM5');

update public.products
set code = 'LB10', updated_at = now()
where code = 'LB'
  and not exists (select 1 from public.products where code = 'LB10');

update public.products
set code = 'Fuan GTT', updated_at = now()
where code = 'GTT'
  and not exists (select 1 from public.products where code = 'Fuan GTT');

update public.products
set spec = '56.7grams tube', updated_at = now()
where code = 'SG15';

update public.products
set spec = '5 pairs for a box or Pair of 5mL', updated_at = now()
where code in ('ASMB', 'ASMBE', 'ASMBN', 'ASMG', 'ASMPNK', 'ASMW', 'ASMBLK');

commit;


-- ---------------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------------
-- 1. The new SKUs land at the sheet's per-vial price (x10 = the box column):
--
--      select code, name, spec, vial_price, vial_price * 10 as box_price, stock
--      from public.products
--      where code in ('DHX5', 'DHX10', 'CBL514', 'Purple GTT', 'ASMPUR', 'RP226');
--
-- 2. The renamed rows answer to the new codes, and the old ones are gone:
--
--      select code, vial_price, stock from public.products
--      where code in ('SM5', 'SM55', 'LB10', 'LB', 'Fuan GTT', 'GTT');
--
-- 3. Row count goes up by exactly five on the live table (the renames add
--    nothing, and RP226 is already there):
--
--      select count(*) from public.products;
