-- 012: FEFO mesajina urun adi, lot, raflar ve toplam miktar eklendi
-- Kural ayni (010): cikista ayni urunun daha yakin SKT'li, stoklu partisi varsa reddedilir.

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
  v_fefo record;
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
      v_reason := 'SKT geçmiş ürün sevk veya transfer edilemez. İmha başlatılmalıdır.';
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

  -- FEFO: çıkışta daha yakın SKT'li (süresi geçmemiş, stoğu olan) parti varsa reddet.
  -- Mesajda ürün adı, lot, SKT, raflar ve toplam miktar gösterilir.
  if v_reason is null and p_type = 'cikis' then
    select p.name, p.code, p.unit, l.lot_no, l.expiry_date,
           string_agg(loc.code || ' (' || trim_scale(sb.quantity)::text || ')', ', ' order by loc.code) as raflar,
           sum(sb.quantity) as toplam
      into v_fefo
      from public.lots l
      join public.products p on p.id = l.product_id
      join public.stock_balances sb on sb.lot_id = l.id and sb.quantity > 0
      join public.locations loc on loc.id = sb.location_id
     where l.product_id = v_lot.product_id
       and l.id <> v_lot.id
       and l.expiry_date >= current_date
       and l.expiry_date < v_lot.expiry_date
     group by p.name, p.code, p.unit, l.id, l.lot_no, l.expiry_date
     order by l.expiry_date, l.lot_no
     limit 1;

    if found then
      v_reason := 'FEFO kuralı: ' || v_fefo.name || ' (' || v_fefo.code
        || ') ürününün daha yakın SKT''li partisi var. Önce Lot ' || v_fefo.lot_no
        || ' kullanılmalı (SKT ' || to_char(v_fefo.expiry_date, 'DD.MM.YYYY')
        || ', raf: ' || v_fefo.raflar
        || ', toplam ' || trim_scale(v_fefo.toplam)::text || ' ' || v_fefo.unit || ')';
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