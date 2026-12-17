-- 005: urunlere barkod alani ekler (Supabase SQL Editor'da calistirilir)
alter table public.products add column if not exists barcode text;

create unique index if not exists products_barcode_key
  on public.products (barcode)
  where barcode is not null;

-- Test urunlerine ornek barkodlar
update public.products set barcode = '8690000000011' where code = 'URN-001' and barcode is null;
update public.products set barcode = '8690000000028' where code = 'URN-002' and barcode is null;
update public.products set barcode = '8690000000035' where code = 'URN-003' and barcode is null;
