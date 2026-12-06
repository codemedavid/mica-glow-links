-- Sync: the GB mini 12/8 Updated Pricelist ("Mica - Pricelist 8_25_25",
-- Updated Pricelist tab, export "Updated_Pricelist_4", received 2026-12-06).
--
-- Compared row by row against the catalogue (through 0011) on 2026-12-06:
-- every per-vial price on the sheet already matches, so nothing here reprices
-- an existing row. Scoped to the codes below, like 0006-0011, so no price the
-- owner has edited from the admin page can be reverted by this file.
--
-- What changes:
--   * New: four 5 mL skin booster serums -- TRXGTTSB (tranexamic acid +
--     glutathione), NIASB (niacinamide), SNAP8SB (Snap-8) and BBWHITESB
--     (BB White) at 2,880 a box of 10 -- and KPV30 (KPV 30mg) at 11,960 a
--     box. vial_price is the sheet's "Per vial cost" column (box / 10); for
--     KPV30 the box column is taken over the stale $90 USD cell. Names are
--     the first line of the description (the rest is sales copy and the INCI
--     list); KPV30 has a blank name cell and is named like KPV20. stock is
--     'unknown': both on-hand columns are blank for all five.
--   * Renamed: Fuan GTT -> GTT FUAN and Purple GTT -> GTT PURPLE, the codes
--     the sheet now uses for the same products at the same prices. Renamed in
--     place so the admin's price and stock edits carry over.
--
-- Left out on purpose (unchanged since 0011):
--   * NS10 -- the sheet still reads 275, the 5-ampoule pack price.
--   * FR5 -- OUT OF STOCK in place of a price.
--   * GHKHM -- already on the site from the admin page.
--   * SM2 and 332 -- off the sheet; removing a product is the owner's call.
--   * The Niimbot printers -- group-buy hardware with no per-vial price.
--   * Stock and names on existing rows -- set from the admin page.
--
-- Apply with `supabase db push`, or paste into Dashboard -> SQL Editor -> Run.

begin;

insert into public.products (code, name, spec, vial_price, stock, category) values
  ('TRXGTTSB', 'Tranexamic Acid+Glutathione Skin Booster Serum 5mL with silicone nozzle applicator', '5mL /vial, 10 vials/kits', 288, 'unknown', 'Peptides'),
  ('NIASB', 'Niacinamide Skin Booster Serum 5mL with silicone nozzle applicator', '5mL /vial, 10 vials/kits', 288, 'unknown', 'Peptides'),
  ('SNAP8SB', 'Snap-8 Skin Booster Serum 5mL with silicone nozzle applicator', '5mL /vial, 10 vials/kits', 288, 'unknown', 'Peptides'),
  ('BBWHITESB', 'BB White Serum 5mL with silicone nozzle applicator', '5mL /vial, 10 vials/kits', 288, 'unknown', 'Peptides'),
  ('KPV30', 'KPV 30mg', '30 mg/vial, 10 vials/kits', 1196, 'unknown', 'Peptides')
on conflict (code) do update set
  name       = excluded.name,
  spec       = excluded.spec,
  vial_price = excluded.vial_price,
  stock      = excluded.stock,
  updated_at = now();

-- Guarded so a re-run, or a database where the new code already exists, is a
-- no-op.
update public.products
set code = 'GTT FUAN', updated_at = now()
where code = 'Fuan GTT'
  and not exists (select 1 from public.products where code = 'GTT FUAN');

update public.products
set code = 'GTT PURPLE', updated_at = now()
where code = 'Purple GTT'
  and not exists (select 1 from public.products where code = 'GTT PURPLE');

commit;


-- ---------------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------------
-- 1. The new SKUs land at the sheet's per-vial price (x10 = the box column):
--
--      select code, name, spec, vial_price, vial_price * 10 as box_price, stock
--      from public.products
--      where code in ('TRXGTTSB', 'NIASB', 'SNAP8SB', 'BBWHITESB', 'KPV30');
--
-- 2. The glutathiones answer to the new codes, and the old ones are gone:
--
--      select code, vial_price, stock from public.products
--      where code in ('GTT FUAN', 'Fuan GTT', 'GTT PURPLE', 'Purple GTT');
--
-- 3. Row count goes up by exactly five (the renames add nothing):
--
--      select count(*) from public.products;
