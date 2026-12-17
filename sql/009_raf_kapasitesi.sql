-- 009: Raf kapasitesi
-- Her rafin tek bir toplam kapasitesi olur (tum urunlerin miktar toplami).
-- capacity bos (NULL) ise raf sinirsizdir; mevcut raflar bozulmaz.

alter table public.locations
  add column if not exists capacity numeric check (capacity > 0);

-- apply_movement: onay aninda kapasite kontrolu (hedef raf kilitlenir)
create or replace function public.apply_movement(p_m stock_movements)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_lot public.lots%rowtype;
  v_product public.products%rowtype;
  v_loc public.locations%rowtype;
  v_updated integer;
  v_load numeric;
begin
  select * into v_lot from public.lots where id = p_m.lot_id;
  select * into v_product from public.products where id = p_m.product_id;

  -- Giriş, çıkış ve transfer geçmiş SKT'li ürünle yapılamaz.
  -- İmha, iade ve düzeltme bu kuraldan muaftır.
  if p_m.movement_type in ('giris', 'cikis', 'transfer') and v_lot.expiry_date < current_date then
    return 'SKT geçmiş ürün için bu işlem yapılamaz';
  end if;

  if p_m.to_location_id is not null then
    -- Hedef raf satırını kilitle (aynı anda iki işlem kapasiteyi aşmasın)
    select * into v_loc from public.locations
     where id = p_m.to_location_id
     for update;

    if v_loc.id is null or v_loc.storage_type <> v_product.storage_requirement then
      return 'Ürünün saklama koşulu hedef konumla uyuşmuyor';
    end if;

    -- Kapasite kontrolü (kapasite boşsa sınırsız)
    if v_loc.capacity is not null then
      select coalesce(sum(quantity), 0) into v_load
        from public.stock_balances
       where location_id = p_m.to_location_id;

      if v_load + p_m.quantity > v_loc.capacity then
        return 'Raf kapasitesi aşılıyor';
      end if;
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
$function$;

-- submit_movement: istek anda erken kapasite kontrolu
create or replace function public.submit_movement(p_request_id uuid, p_type movement_type, p_product_id uuid DEFAULT NULL::uuid, p_lot_no text DEFAULT NULL::text, p_expiry_date date DEFAULT NULL::date, p_lot_id uuid DEFAULT NULL::uuid, p_from_location_id uuid DEFAULT NULL::uuid, p_to_location_id uuid DEFAULT NULL::uuid, p_quantity numeric DEFAULT NULL::numeric, p_note text DEFAULT NULL::text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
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
    -- Erken kapasite kontrolü (onay anında tekrar kontrol edilir)
    elsif v_loc.capacity is not null
      and (select coalesce(sum(quantity), 0) from public.stock_balances
            where location_id = p_to_location_id) + p_quantity > v_loc.capacity then
      v_reason := 'Raf kapasitesi aşılıyor';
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
$function$;