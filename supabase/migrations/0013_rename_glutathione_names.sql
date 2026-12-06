-- Rename: the two glutathiones take the names the GB mini 12/8 sheet uses,
-- so a customer can tell them apart without reading the code. Price, spec
-- and stock are left as they are. Requested by the owner on 2026-12-06.
--
-- Apply with `supabase db push`, or paste into Dashboard -> SQL Editor -> Run.

begin;

update public.products
set name = 'FUAN - Glutathione 1500mg', updated_at = now()
where code = 'GTT FUAN';

update public.products
set name = 'PURPLE - Glutathione 1500mg', updated_at = now()
where code = 'GTT PURPLE';

commit;

-- Verification:
--
--      select code, name, vial_price, stock from public.products
--      where code in ('GTT FUAN', 'GTT PURPLE');
