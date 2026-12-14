-- =========================================================
-- Eczane Deposu Stok Takip
-- 001: Türler, tablolar ve yeni kullanıcı tetikleyicisi
-- =========================================================

create type public.storage_type as enum ('oda_sicakligi', 'soguk_zincir');

-- admin: kullanıcı ve tanım yönetimi
-- mesul_mudur: onay/red, imha ve iade, kontrollü ürünler, sayım düzeltme
-- operasyon: mal kabul (giriş) ve sipariş/sevkiyat (çıkış) bildirimi
create type public.user_role as enum ('admin', 'mesul_mudur', 'operasyon');

create type public.movement_type as enum ('giris', 'cikis', 'transfer', 'duzeltme', 'imha', 'iade');

-- beklemede: onay bekliyor, stok henüz değişmedi
-- onaylandi: stok değişti
-- reddedildi: stok değişmedi
create type public.movement_status as enum ('beklemede', 'onaylandi', 'reddedildi');

-- Kullanıcı profili (Supabase Auth ile birebir eşleşir)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  role public.user_role not null default 'operasyon',
  is_active boolean not null default true   -- çıkarma: silinmez, pasifleştirilir, geçmiş korunur
);

-- Şube / depo
create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null
);

-- Raf / konum. Saklama türü konumun bir özelliğidir.
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.warehouses (id),
  code text not null,
  storage_type public.storage_type not null,
  unique (warehouse_id, code)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  unit text not null check (unit in ('adet', 'kutu', 'koli', 'kg', 'l')),
  storage_requirement public.storage_type not null,
  is_controlled boolean not null default false,                        -- kırmızı/yeşil reçeteli ürün
  min_stock numeric(12, 2) not null default 0 check (min_stock >= 0)   -- kritik stok seviyesi
);

-- Parti (lot). Lot numarası ürün başına tekildir. SKT partinin özelliğidir.
create table public.lots (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id),
  lot_no text not null,
  expiry_date date not null,
  created_at timestamptz not null default now(),
  unique (product_id, lot_no)
);

-- Anlık stok. Yalnızca onaylanan hareketler bu tabloyu değiştirir.
create table public.stock_balances (
  lot_id uuid not null references public.lots (id),
  location_id uuid not null references public.locations (id),
  quantity numeric(12, 2) not null default 0 check (quantity >= 0),
  primary key (lot_id, location_id)
);

-- Stok hareketleri. Kayıtlar silinmez, yalnızca durumu değişir.
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,          -- istemcinin ürettiği tekil anahtar, çift gönderimi engeller
  movement_type public.movement_type not null,
  status public.movement_status not null default 'beklemede',
  product_id uuid not null references public.products (id),
  lot_id uuid not null references public.lots (id),
  from_location_id uuid references public.locations (id),
  to_location_id uuid references public.locations (id),
  quantity numeric(12, 2) not null check (quantity > 0),
  note text,
  requested_by uuid not null references public.profiles (id),
  requested_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,                       -- red gerekçesi veya onay notu / imza metni
  check (
    case movement_type
      when 'giris' then from_location_id is null and to_location_id is not null
      when 'cikis' then from_location_id is not null and to_location_id is null
      when 'transfer' then from_location_id is not null and to_location_id is not null
                           and from_location_id <> to_location_id
      when 'duzeltme' then num_nonnulls(from_location_id, to_location_id) = 1
      when 'imha' then from_location_id is not null and to_location_id is null
      when 'iade' then from_location_id is not null and to_location_id is null
    end
  ),
  check (
    (status = 'beklemede' and decided_by is null and decided_at is null)
    or (status <> 'beklemede' and decided_by is not null and decided_at is not null)
  )
);

create index stock_movements_status_idx on public.stock_movements (status, requested_at);
create index stock_movements_product_idx on public.stock_movements (product_id, requested_at desc);

-- Engellenen işlemlerin denetim kaydı
create table public.rejected_attempts (
  id bigint generated always as identity primary key,
  request_id uuid,
  attempted_by uuid references auth.users (id) on delete set null,  -- profili olmayan kullanıcı da kaydedilebilsin
  movement_type text,
  reason text not null,
  created_at timestamptz not null default now()
);

-- Yeni kullanıcı kaydolunca profil otomatik oluşur (varsayılan rol: operasyon)
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email));
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
