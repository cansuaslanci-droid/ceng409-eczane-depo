-- 007: recete turu (beyaz, kirmizi, yesil, mor, turuncu) ve admin urun silme yetkisi.
-- Kirmizi ve yesil receteli urunler otomatik kontrollu olur (yalnizca mesul mudur isler).
-- Supabase SQL Editor'da calistirilir.
do $$
begin
  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'prescription_type'
  ) then
    create type public.prescription_type as enum ('beyaz', 'kirmizi', 'yesil', 'mor', 'turuncu');
  end if;
end $$;

alter table public.products
  add column if not exists prescription_type public.prescription_type not null default 'beyaz';

update public.products
   set prescription_type = 'kirmizi'
 where is_controlled = true and prescription_type = 'beyaz';

create or replace function public.products_sync_controlled()
returns trigger
language plpgsql
as $f$
begin
  new.is_controlled := new.prescription_type in ('kirmizi', 'yesil');
  return new;
end
$f$;

drop trigger if exists products_sync_controlled on public.products;
create trigger products_sync_controlled
  before insert or update on public.products
  for each row execute function public.products_sync_controlled();

grant delete on public.products to authenticated;
drop policy if exists products_admin_delete on public.products;
create policy products_admin_delete on public.products
  for delete to authenticated
  using (public.app_user_role() = 'admin');
