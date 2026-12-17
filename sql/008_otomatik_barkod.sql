-- 008: barkod bos birakilirsa otomatik verilir (869000000 + 4 haneli siradaki numara).
-- Supabase SQL Editor'da calistirilir.
create or replace function public.products_auto_barcode()
returns trigger
language plpgsql
as $f$
declare
  v_next int;
begin
  if new.barcode is null or btrim(new.barcode) = '' then
    perform pg_advisory_xact_lock(hashtext('products_auto_barcode'));
    select coalesce(max(substring(barcode from 10 for 4)::int), 0) + 1
      into v_next
      from public.products
     where barcode ~ '^869000000[0-9]{4}$';
    new.barcode := '869000000' || lpad(v_next::text, 4, '0');
  end if;
  return new;
end
$f$;

drop trigger if exists products_auto_barcode on public.products;
create trigger products_auto_barcode
  before insert on public.products
  for each row execute function public.products_auto_barcode();
