-- =========================================================
-- Eczane Deposu Stok Takip
-- 002: Yetkiler, iş kuralları, onay akışı, kritik stok ve RLS
-- 001 dosyasından sonra çalıştırın.
--
-- YETKİ MATRİSİ
--   admin        : kullanıcı yönetimi (aktif/pasif, rol), şube/depo, raf, ürün tanımı.
--                  Stok hareketi yapmaz.
--   mesul_mudur  : tüm stok hareketleri, bildirim onay/red, imha ve iade,
--                  kontrollü ürünler, sayım düzeltme, transfer.
--                  Kendi hareketleri anında onaylanır.
--   operasyon    : mal kabul (giriş) ve sipariş/sevkiyat (çıkış) bildirimi.
--                  Bildirimler mesul müdür onayına düşer, onaylanana kadar stok değişmez.
--                  Kontrollü ürün ve transfer yapamaz.
--
-- Tasarım notu: Stok tablolarına istemci doğrudan yazamaz. Tüm değişiklikler
-- submit_movement ve decide_movement fonksiyonlarından geçer. Engellenen her işlem
-- rejected_attempts tablosuna yazılır.
-- =========================================================

-- Giriş yapan kullanıcının rolü. Pasif kullanıcı için NULL döner.
create or replace function public.app_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

-- Hareket türünü kimlerin başlatabileceği
create or replace function public.allowed_roles_for(p_type public.movement_type)
returns public.user_role[]
language sql
immutable
as $$
  select case p_type
    when 'giris' then array['operasyon', 'mesul_mudur']::public.user_role[]
    when 'cikis' then array['operasyon', 'mesul_mudur']::public.user_role[]
    else array['mesul_mudur']::public.user_role[]
  end
$$;

-- Engellenen işlemi denetim tablosuna yazar. Hata fırlatmaz, böylece kayıt geri alınmaz.
create or replace function public.log_rejection(
  p_request_id uuid,
  p_type text,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.rejected_attempts (request_id, attempted_by, movement_type, reason)
  values (p_request_id, auth.uid(), p_type, p_reason);
  return jsonb_build_object('ok', false, 'reason', p_reason);
end;
$$;

-- Ortak kontroller: rol yetkisi, miktar, ürün varlığı, kontrollü ürün kuralı.
-- Sorun yoksa NULL, varsa Türkçe neden döner.
create or replace function public.check_common(
  p_type public.movement_type,
  p_product_id uuid,
  p_quantity numeric
) returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_product public.products%rowtype;
begin
  v_role := public.app_user_role();
  if v_role is null then
    return 'Kullanıcı aktif değil veya profili yok';
  end if;

  if not (v_role = any (public.allowed_roles_for(p_type))) then
    return 'Bu işlem türü için yetkiniz yok';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    return 'Miktar sıfırdan büyük olmalı';
  end if;

  select * into v_product from public.products where id = p_product_id;
  if v_product.id is null then
    return 'Ürün bulunamadı';
  end if;

  if v_product.is_controlled and v_role <> 'mesul_mudur' then
    return 'Kontrollü ürün yalnızca mesul müdür tarafından işlenebilir';
  end if;

  return null;
end;
$$;

-- Onaylanmış bir hareketi stoğa uygular. Sorun varsa NULL dışı neden döner
-- ve hiçbir bakiye değişmez. Çağıran fonksiyon bu sonucu kullanır.
create or replace function public.apply_movement(p_m public.stock_movements)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lot public.lots%rowtype;
  v_product public.products%rowtype;
  v_loc public.locations%rowtype;
  v_updated integer;
begin
  select * into v_lot from public.lots where id = p_m.lot_id;
  select * into v_product from public.products where id = p_m.product_id;

  -- Giriş, çıkış ve transfer geçmiş SKT'li ürünle yapılamaz.
  -- İmha, iade ve düzeltme bu kuraldan muaftır.
  if p_m.movement_type in ('giris', 'cikis', 'transfer') and v_lot.expiry_date < current_date then
    return 'SKT geçmiş ürün için bu işlem yapılamaz';
  end if;

  if p_m.to_location_id is not null then
    select * into v_loc from public.locations where id = p_m.to_location_id;
    if v_loc.id is null or v_loc.storage_type <> v_product.storage_requirement then
      return 'Ürünün saklama koşulu hedef konumla uyuşmuyor';
    end if;
  end if;

  -- Önce kaynaktan düş (koşullu). Yetersizse hiçbir satır değişmez.
  if p_m.from_location_id is not null then
    update public.stock_balances
       set quantity = quantity - p_m.quantity
     where lot_id = p_m.lot_id
       and location_id = p_m.from_location_id
       and quantity >= p_m.quantity;
    get diagnostics v_updated = row_count;

    if v_updated = 0 then
      return 'Kaynak konumda yeterli stok yok';
    end if;
  end if;

  if p_m.to_location_id is not null then
    insert into public.stock_balances (lot_id, location_id, quantity)
    values (p_m.lot_id, p_m.to_location_id, p_m.quantity)
    on conflict (lot_id, location_id)
    do update set quantity = public.stock_balances.quantity + excluded.quantity;
  end if;

  return null;
end;
$$;

-- ---------------------------------------------------------
-- HAREKET TALEBİ
-- Mesul müdür: hareket anında uygulanır (onaylandi).
-- Operasyon: hareket beklemede kalır, mesul müdür karar verir.
-- ---------------------------------------------------------
create or replace function public.submit_movement(
  p_request_id uuid,
  p_type public.movement_type,
  p_product_id uuid default null,       -- yalnızca giriş için
  p_lot_no text default null,           -- yalnızca giriş için
  p_expiry_date date default null,      -- yalnızca giriş için
  p_lot_id uuid default null,           -- giriş dışındaki türler için
  p_from_location_id uuid default null,
  p_to_location_id uuid default null,
  p_quantity numeric default null,
  p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_lot public.lots%rowtype;
  v_product public.products%rowtype;
  v_loc public.locations%rowtype;
  v_product_id uuid;
  v_lot_id uuid;
  v_reason text;
  v_movement public.stock_movements%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Oturum gerekli';
  end if;

  if exists (select 1 from public.stock_movements where request_id = p_request_id) then
    perform public.log_rejection(p_request_id, p_type::text, 'Çift gönderim: bu işlem zaten kayıtlı');
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  v_role := public.app_user_role();

  if p_type = 'giris' then
    v_product_id := p_product_id;
  else
    select * into v_lot from public.lots where id = p_lot_id;
    if v_lot.id is null then
      return public.log_rejection(p_request_id, p_type::text, 'Parti bulunamadı');
    end if;
    v_product_id := v_lot.product_id;
  end if;

  v_reason := public.check_common(p_type, v_product_id, p_quantity);

  if v_reason is null then
    select * into v_product from public.products where id = v_product_id;

    if p_type = 'giris' and (p_lot_no is null or btrim(p_lot_no) = '') then
      v_reason := 'Lot numarası zorunlu';
    elsif p_type = 'giris' and (p_expiry_date is null or p_expiry_date < current_date) then
      v_reason := 'SKT geçmiş veya girilmemiş ürün kabul edilemez';
    elsif p_type in ('duzeltme', 'imha', 'iade') and (p_note is null or btrim(p_note) = '') then
      v_reason := 'Bu işlem türü için açıklama zorunlu';
    elsif p_type = 'transfer' and p_from_location_id = p_to_location_id then
      v_reason := 'Kaynak ve hedef konum aynı olamaz';
    elsif p_type in ('cikis', 'transfer') and v_lot.expiry_date < current_date then
      v_reason := 'SKT geçmiş ürün sevk veya transfer edilemez';
    elsif (p_type = 'giris' and (p_from_location_id is not null or p_to_location_id is null))
       or (p_type in ('cikis', 'imha', 'iade') and (p_from_location_id is null or p_to_location_id is not null))
       or (p_type = 'transfer' and (p_from_location_id is null or p_to_location_id is null))
       or (p_type = 'duzeltme' and num_nonnulls(p_from_location_id, p_to_location_id) <> 1)
    then
      v_reason := 'Kaynak ve hedef konum bu işlem türü için uygun değil';
    end if;
  end if;

  -- Giriş: aynı lot numarası farklı SKT ile kayıtlı olamaz
  if v_reason is null and p_type = 'giris' then
    select * into v_lot from public.lots where product_id = p_product_id and lot_no = p_lot_no;
    if v_lot.id is not null and v_lot.expiry_date <> p_expiry_date then
      v_reason := 'Bu lot numarası farklı bir SKT ile zaten kayıtlı';
    end if;
  end if;

  if v_reason is null and p_to_location_id is not null then
    select * into v_loc from public.locations where id = p_to_location_id;
    if v_loc.id is null then
      v_reason := 'Hedef konum bulunamadı';
    elsif v_loc.storage_type <> v_product.storage_requirement then
      v_reason := 'Ürünün saklama koşulu hedef konumla uyuşmuyor';
    end if;
  end if;

  -- Erken stok kontrolü (operasyon için hızlı geri bildirim; onay anında tekrar kontrol edilir)
  if v_reason is null and p_from_location_id is not null then
    if not exists (
      select 1 from public.stock_balances
       where lot_id = v_lot.id
         and location_id = p_from_location_id
         and quantity >= p_quantity
    ) then
      v_reason := 'Kaynak konumda yeterli stok yok';
    end if;
  end if;

  if v_reason is not null then
    return public.log_rejection(p_request_id, p_type::text, v_reason);
  end if;

  if p_type = 'giris' then
    if v_lot.id is null then
      insert into public.lots (product_id, lot_no, expiry_date)
      values (p_product_id, p_lot_no, p_expiry_date)
      returning id into v_lot_id;
    else
      v_lot_id := v_lot.id;
    end if;
  else
    v_lot_id := v_lot.id;
  end if;

  insert into public.stock_movements
    (request_id, movement_type, status, product_id, lot_id, from_location_id, to_location_id,
     quantity, note, requested_by)
  values
    (p_request_id, p_type, 'beklemede', v_product_id, v_lot_id, p_from_location_id, p_to_location_id,
     p_quantity, p_note, auth.uid())
  returning * into v_movement;

  if v_role = 'mesul_mudur' then
    v_reason := public.apply_movement(v_movement);

    if v_reason is null then
      update public.stock_movements
         set status = 'onaylandi', decided_by = auth.uid(), decided_at = now()
       where id = v_movement.id;
      return jsonb_build_object('ok', true, 'movement_id', v_movement.id, 'status', 'onaylandi');
    end if;

    update public.stock_movements
       set status = 'reddedildi', decided_by = auth.uid(), decided_at = now(), decision_note = v_reason
     where id = v_movement.id;
    perform public.log_rejection(p_request_id, p_type::text, v_reason);
    return jsonb_build_object('ok', false, 'movement_id', v_movement.id, 'reason', v_reason);
  end if;

  return jsonb_build_object('ok', true, 'movement_id', v_movement.id, 'status', 'beklemede');
end;
$$;

-- ---------------------------------------------------------
-- BİLDİRİM KARARI (yalnızca mesul müdür)
-- p_decision: 'onay' veya 'red'
-- Onay: stok burada uygulanır. Uygulanamazsa bildirim reddedilmiş olarak kapanır.
-- ---------------------------------------------------------
create or replace function public.decide_movement(
  p_movement_id uuid,
  p_decision text,
  p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_m public.stock_movements%rowtype;
  v_reason text;
begin
  if auth.uid() is null then
    raise exception 'Oturum gerekli';
  end if;

  -- Satırı kilitle: aynı bildirim iki kişi tarafından aynı anda karara bağlanamaz
  select * into v_m from public.stock_movements where id = p_movement_id for update;
  if v_m.id is null then
    return jsonb_build_object('ok', false, 'reason', 'Bildirim bulunamadı');
  end if;

  if public.app_user_role() is distinct from 'mesul_mudur' then
    return public.log_rejection(v_m.request_id, v_m.movement_type::text,
      'Bildirim kararı yalnızca mesul müdür tarafından verilebilir');
  end if;

  if v_m.status <> 'beklemede' then
    return public.log_rejection(v_m.request_id, v_m.movement_type::text,
      'Bu bildirim zaten sonuçlanmış');
  end if;

  if p_decision = 'red' then
    if p_note is null or btrim(p_note) = '' then
      return public.log_rejection(v_m.request_id, v_m.movement_type::text,
        'Red için gerekçe zorunlu');
    end if;

    update public.stock_movements
       set status = 'reddedildi', decided_by = auth.uid(), decided_at = now(), decision_note = p_note
     where id = v_m.id;
    return jsonb_build_object('ok', true, 'status', 'reddedildi');
  end if;

  if p_decision <> 'onay' then
    return public.log_rejection(v_m.request_id, v_m.movement_type::text,
      'Geçersiz karar: onay veya red olmalı');
  end if;

  if v_m.movement_type in ('imha', 'iade') and (p_note is null or btrim(p_note) = '') then
    return public.log_rejection(v_m.request_id, v_m.movement_type::text,
      'İmha ve iade onayı için not zorunlu');
  end if;

  v_reason := public.apply_movement(v_m);

  if v_reason is null then
    update public.stock_movements
       set status = 'onaylandi', decided_by = auth.uid(), decided_at = now(), decision_note = p_note
     where id = v_m.id;
    return jsonb_build_object('ok', true, 'status', 'onaylandi');
  end if;

  update public.stock_movements
     set status = 'reddedildi', decided_by = auth.uid(), decided_at = now(), decision_note = v_reason
   where id = v_m.id;
  perform public.log_rejection(v_m.request_id, v_m.movement_type::text, v_reason);
  return jsonb_build_object('ok', false, 'reason', v_reason);
end;
$$;

-- ---------------------------------------------------------
-- KRİTİK STOK GÖRÜNÜMÜ
-- Toplam stok ürünün min_stock değerinin altındaysa listelenir.
-- security_invoker: görünüm, sorgu yapanın RLS yetkileriyle çalışır.
-- ---------------------------------------------------------
create or replace view public.critical_stock
with (security_invoker = true) as
select
  p.id as product_id,
  p.code,
  p.name,
  p.min_stock,
  coalesce(sum(sb.quantity), 0) as total_quantity
from public.products p
left join public.lots l on l.product_id = p.id
left join public.stock_balances sb on sb.lot_id = l.id
group by p.id, p.code, p.name, p.min_stock
having coalesce(sum(sb.quantity), 0) < p.min_stock;

-- ---------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.warehouses enable row level security;
alter table public.locations enable row level security;
alter table public.products enable row level security;
alter table public.lots enable row level security;
alter table public.stock_balances enable row level security;
alter table public.stock_movements enable row level security;
alter table public.rejected_attempts enable row level security;

-- Okuma
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.app_user_role() in ('admin', 'mesul_mudur'));
create policy warehouses_select on public.warehouses for select to authenticated using (true);
create policy locations_select on public.locations for select to authenticated using (true);
create policy products_select on public.products for select to authenticated using (true);
create policy lots_select on public.lots for select to authenticated using (true);
create policy balances_select on public.stock_balances for select to authenticated using (true);
create policy movements_select on public.stock_movements for select to authenticated using (true);
create policy rejected_select on public.rejected_attempts for select to authenticated
  using (public.app_user_role() in ('admin', 'mesul_mudur'));

-- Kullanıcı yönetimi: yalnızca admin rol atayabilir ve pasifleştirebilir
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.app_user_role() = 'admin')
  with check (public.app_user_role() = 'admin');

-- Tanımlar (şube/depo, raf, ürün kartı): yalnızca admin
create policy warehouses_admin_insert on public.warehouses for insert to authenticated
  with check (public.app_user_role() = 'admin');
create policy warehouses_admin_update on public.warehouses for update to authenticated
  using (public.app_user_role() = 'admin') with check (public.app_user_role() = 'admin');
create policy locations_admin_insert on public.locations for insert to authenticated
  with check (public.app_user_role() = 'admin');
create policy locations_admin_update on public.locations for update to authenticated
  using (public.app_user_role() = 'admin') with check (public.app_user_role() = 'admin');
create policy products_admin_insert on public.products for insert to authenticated
  with check (public.app_user_role() = 'admin');
create policy products_admin_update on public.products for update to authenticated
  using (public.app_user_role() = 'admin') with check (public.app_user_role() = 'admin');

-- Stok tablolarına istemci doğrudan yazamaz. Yazma yalnızca yukarıdaki fonksiyonlarla yapılır.
revoke insert, update, delete on public.lots, public.stock_balances,
  public.stock_movements, public.rejected_attempts from anon, authenticated;

-- ---------------------------------------------------------
-- FONKSİYON YETKİLERİ
-- Varsayılan olarak hiçbir fonksiyon dış kullanıcıya açık değildir.
-- Yalnızca arayüzün çağıracağı üç fonksiyon açılır.
-- ---------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.app_user_role() to authenticated;
grant execute on function public.submit_movement(uuid, public.movement_type, uuid, text, date, uuid, uuid, uuid, numeric, text) to authenticated;
grant execute on function public.decide_movement(uuid, text, text) to authenticated;
