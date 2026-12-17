-- 011: Ornek ilac envanteri (100 urun, test verisi)
-- Her urun icin: urun + 1-3 parti + onayli 'giris' hareketi + stok satiri.
-- Stok toplami ile hareket toplami tutarli kalir. Yalnizca bir kez calistirin.

do $$
declare
  r record;
  v_user uuid;
  v_wh uuid;
  v_prod uuid;
  v_lot uuid;
  v_loc uuid;
  v_code text;
  v_storage public.storage_type;
  v_h int;
  v_nlots int;
  i int;
  v_cat int;
  v_days int;
  v_exp date;
  v_qty numeric;
  v_min numeric;
  v_shelf text;
  v_when timestamptz;
  v_shelves_o text[] := array['A-01','RAF-B01','RAF-B02','RAF-B03','RAF-B04'];
  v_shelves_s text[] := array['SOG-01','SOG-02','SOG-03'];
begin
  if exists (select 1 from public.products where code = 'ILC-001') then
    raise exception 'Ornek ilaclar zaten eklenmis (ILC-001 var). Tekrar calistirmayin.';
  end if;

  select id into v_user from public.profiles where role = 'mesul_mudur' order by id limit 1;
  if v_user is null then
    select id into v_user from public.profiles where role = 'admin' order by id limit 1;
  end if;
  if v_user is null then
    raise exception 'Mudur veya admin profili bulunamadi';
  end if;

  select id into v_wh from public.warehouses where code = 'EDP-01';
  if v_wh is null then
    raise exception 'EDP-01 deposu bulunamadi';
  end if;

  insert into public.locations (warehouse_id, code, storage_type) values
    (v_wh, 'RAF-B01', 'oda_sicakligi'),
    (v_wh, 'RAF-B02', 'oda_sicakligi'),
    (v_wh, 'RAF-B03', 'oda_sicakligi'),
    (v_wh, 'RAF-B04', 'oda_sicakligi'),
    (v_wh, 'SOG-02',  'soguk_zincir'),
    (v_wh, 'SOG-03',  'soguk_zincir')
  on conflict (warehouse_id, code) do nothing;

  for r in
    select t.ord::int as n,
           split_part(t.item, '|', 1) as name,
           split_part(t.item, '|', 2) as unit,
           split_part(t.item, '|', 3) as sto,
           split_part(t.item, '|', 4) as rx
      from unnest(array[
        'Parasetamol 500 mg Tablet|kutu|o|beyaz',
        'Parasetamol 1000 mg Tablet|kutu|o|beyaz',
        'Parasetamol Surup 120 mg/5 ml|adet|o|beyaz',
        'Ibuprofen 400 mg Tablet|kutu|o|beyaz',
        'Ibuprofen Surup 100 mg/5 ml|adet|o|beyaz',
        'Diklofenak 50 mg Tablet|kutu|o|beyaz',
        'Diklofenak Jel %1|adet|o|beyaz',
        'Asetilsalisilik Asit 100 mg Tablet|kutu|o|beyaz',
        'Amoksisilin 500 mg Kapsul|kutu|o|beyaz',
        'Amoksisilin Klavulanat 1000 mg Tablet|kutu|o|beyaz',
        'Sefuroksim Aksetil 500 mg Tablet|kutu|o|beyaz',
        'Azitromisin 500 mg Tablet|kutu|o|beyaz',
        'Siprofloksasin 500 mg Tablet|kutu|o|beyaz',
        'Doksisiklin 100 mg Kapsul|kutu|o|beyaz',
        'Metronidazol 500 mg Tablet|kutu|o|beyaz',
        'Trimetoprim Sulfametoksazol Tablet|kutu|o|beyaz',
        'Omeprazol 20 mg Kapsul|kutu|o|beyaz',
        'Pantoprazol 40 mg Tablet|kutu|o|beyaz',
        'Esomeprazol 40 mg Tablet|kutu|o|beyaz',
        'Famotidin 40 mg Tablet|kutu|o|beyaz',
        'Metoklopramid 10 mg Tablet|kutu|o|beyaz',
        'Loperamid 2 mg Kapsul|kutu|o|beyaz',
        'Laktuloz Surup|adet|o|beyaz',
        'Oral Rehidrasyon Tuzu|koli|o|beyaz',
        'Amlodipin 5 mg Tablet|kutu|o|beyaz',
        'Amlodipin 10 mg Tablet|kutu|o|beyaz',
        'Ramipril 5 mg Tablet|kutu|o|beyaz',
        'Losartan 50 mg Tablet|kutu|o|beyaz',
        'Metoprolol 50 mg Tablet|kutu|o|beyaz',
        'Bisoprolol 5 mg Tablet|kutu|o|beyaz',
        'Atorvastatin 20 mg Tablet|kutu|o|beyaz',
        'Furosemid 40 mg Tablet|kutu|o|beyaz',
        'Hidroklorotiyazid 25 mg Tablet|kutu|o|beyaz',
        'Warfarin 5 mg Tablet|kutu|o|beyaz',
        'Klopidogrel 75 mg Tablet|kutu|o|beyaz',
        'Metformin 1000 mg Tablet|kutu|o|beyaz',
        'Glimepirid 2 mg Tablet|kutu|o|beyaz',
        'Levotiroksin 100 mcg Tablet|kutu|o|beyaz',
        'Salbutamol Inhaler|adet|o|beyaz',
        'Budesonid Inhaler|adet|o|beyaz',
        'Montelukast 10 mg Tablet|kutu|o|beyaz',
        'Setirizin 10 mg Tablet|kutu|o|beyaz',
        'Loratadin 10 mg Tablet|kutu|o|beyaz',
        'Feksofenadin 180 mg Tablet|kutu|o|beyaz',
        'Ambroksol Surup|adet|o|beyaz',
        'Asetilsistein 600 mg Efervesan Tablet|kutu|o|beyaz',
        'Betametazon Krem|adet|o|beyaz',
        'Mupirosin Merhem|adet|o|beyaz',
        'Klotrimazol Krem|adet|o|beyaz',
        'Flukonazol 150 mg Kapsul|kutu|o|beyaz',
        'Suni Gozyasi Damlasi|adet|o|beyaz',
        'D Vitamini 1000 IU Damla|adet|o|beyaz',
        'B12 Vitamini 1000 mcg Ampul|kutu|o|beyaz',
        'Folik Asit 5 mg Tablet|kutu|o|beyaz',
        'Demir Sulfat 80 mg Tablet|kutu|o|beyaz',
        'C Vitamini 1000 mg Efervesan Tablet|kutu|o|beyaz',
        'Tramadol 50 mg Kapsul|kutu|o|kirmizi',
        'Tramadol 100 mg/ml Damla|adet|o|kirmizi',
        'Morfin Sulfat 10 mg Ampul|kutu|o|kirmizi',
        'Fentanil 25 mcg Flaster|kutu|o|kirmizi',
        'Oksikodon 10 mg Tablet|kutu|o|kirmizi',
        'Diazepam 5 mg Tablet|kutu|o|yesil',
        'Alprazolam 0.5 mg Tablet|kutu|o|yesil',
        'Klonazepam 2 mg Tablet|kutu|o|yesil',
        'Zolpidem 10 mg Tablet|kutu|o|yesil',
        'Izotretinoin 20 mg Kapsul|kutu|o|mor',
        'Metotreksat 2.5 mg Tablet|kutu|o|mor',
        'Mikofenolat 500 mg Tablet|kutu|o|mor',
        'Takrolimus 1 mg Kapsul|kutu|o|mor',
        'Asitretin 25 mg Kapsul|kutu|o|mor',
        'Sertralin 50 mg Tablet|kutu|o|turuncu',
        'Essitalopram 10 mg Tablet|kutu|o|turuncu',
        'Fluoksetin 20 mg Kapsul|kutu|o|turuncu',
        'Venlafaksin 75 mg Kapsul|kutu|o|turuncu',
        'Olanzapin 10 mg Tablet|kutu|o|turuncu',
        'Kuetiapin 100 mg Tablet|kutu|o|turuncu',
        'Risperidon 2 mg Tablet|kutu|o|turuncu',
        'Pregabalin 75 mg Kapsul|kutu|o|turuncu',
        'Insulin Glarjin 100 IU/ml Kalem|adet|s|beyaz',
        'Insulin Aspart 100 IU/ml Kalem|adet|s|beyaz',
        'Insulin NPH 100 IU/ml Flakon|adet|s|beyaz',
        'Hepatit B Asisi|adet|s|beyaz',
        'Influenza Asisi|adet|s|beyaz',
        'Tetanoz Asisi|adet|s|beyaz',
        'Kuduz Asisi|adet|s|beyaz',
        'Pnomokok Asisi|adet|s|beyaz',
        'Eritropoetin 4000 IU Enjektor|adet|s|mor',
        'Adalimumab 40 mg Kalem|adet|s|mor',
        'Etanersept 50 mg Kalem|adet|s|mor',
        'Latanoprost Goz Damlasi|adet|s|beyaz',
        'Oksitosin 10 IU Ampul|kutu|s|beyaz',
        'Glukagon 1 mg Enjektor|adet|s|beyaz',
        'Serum Fizyolojik %0.9 500 ml|koli|o|beyaz',
        'Serum Dekstroz %5 500 ml|koli|o|beyaz',
        'Distile Su|l|o|beyaz',
        'Etil Alkol %70|l|o|beyaz',
        'Povidon Iyot Solusyon|l|o|beyaz',
        'Hidrojen Peroksit %3|l|o|beyaz',
        'Vazelin (eczane hammaddesi)|kg|o|beyaz',
        'Laktoz (eczane hammaddesi)|kg|o|beyaz'
      ]) with ordinality as t(item, ord)
  loop
    v_code := 'ILC-' || lpad(r.n::text, 3, '0');
    v_storage := case when r.sto = 's' then 'soguk_zincir'::public.storage_type
                      else 'oda_sicakligi'::public.storage_type end;
    v_h := abs(hashtext(v_code));
    v_min := case when v_h % 7 = 0 then 1000 else 10 + ((v_h / 7) % 12) * 10 end;

    insert into public.products
      (code, name, unit, storage_requirement, is_controlled, min_stock, prescription_type)
    values
      (v_code, r.name, r.unit, v_storage, r.rx in ('kirmizi', 'yesil'), v_min,
       r.rx::public.prescription_type)
    returning id into v_prod;

    v_nlots := 1 + (v_h / 3) % 3;

    for i in 1..v_nlots loop
      v_cat := abs(hashtext(v_code || 'c' || i::text)) % 20;
      v_days := case
        when v_cat = 0 then -(1 + abs(hashtext(v_code || 'e' || i::text)) % 90)
        when v_cat between 1 and 3 then 3 + abs(hashtext(v_code || 'y' || i::text)) % 26
        else 40 + abs(hashtext(v_code || 'u' || i::text)) % 800
      end;
      v_exp := current_date + v_days;

      v_qty := case
        when abs(hashtext(v_code || 'q' || i::text)) % 10 = 0
          then 400 + abs(hashtext(v_code || 'Q' || i::text)) % 600
        else 5 + abs(hashtext(v_code || 'p' || i::text)) % 195
      end;

      v_shelf := case
        when v_storage = 'soguk_zincir'
          then v_shelves_s[1 + abs(hashtext(v_code || 's' || i::text)) % 3]
        else v_shelves_o[1 + abs(hashtext(v_code || 's' || i::text)) % 5]
      end;
      select id into v_loc from public.locations where warehouse_id = v_wh and code = v_shelf;

      insert into public.lots (product_id, lot_no, expiry_date)
      values (v_prod, 'L' || lpad(r.n::text, 3, '0') || '-' || i::text, v_exp)
      returning id into v_lot;

      v_when := now()
        - ((abs(hashtext(v_code || 'w' || i::text)) % 45)::text || ' days')::interval
        - ((abs(hashtext(v_code || 'h' || i::text)) % 600)::text || ' minutes')::interval;

      insert into public.stock_movements
        (request_id, movement_type, status, product_id, lot_id, to_location_id,
         quantity, note, requested_by, requested_at, decided_by, decided_at)
      values
        (gen_random_uuid(), 'giris', 'onaylandi', v_prod, v_lot, v_loc,
         v_qty, 'Ornek baslangic stogu (011)', v_user, v_when, v_user,
         v_when + interval '30 minutes');

      insert into public.stock_balances (lot_id, location_id, quantity)
      values (v_lot, v_loc, v_qty);
    end loop;
  end loop;
end
$$;

-- Ozet ve tutarlilik kontrolu
select
  (select count(*) from public.products where code like 'ILC-%') as urun_sayisi,
  (select count(*) from public.lots l join public.products p on p.id = l.product_id
    where p.code like 'ILC-%') as parti_sayisi,
  (select coalesce(sum(sb.quantity), 0) from public.stock_balances sb
     join public.lots l on l.id = sb.lot_id
     join public.products p on p.id = l.product_id
    where p.code like 'ILC-%') as stok_toplami,
  (select coalesce(sum(m.quantity), 0) from public.stock_movements m
     join public.products p on p.id = m.product_id
    where p.code like 'ILC-%' and m.status = 'onaylandi' and m.movement_type = 'giris') as hareket_toplami;
