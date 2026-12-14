-- Yerel test senaryoları (sürüm 2: roller ve onay akışı). Teslim edilecek.
\set ON_ERROR_STOP 0

\echo '=== KURULUM: test kullanıcıları (süper kullanıcı)'
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'admin@test.local',     '{"full_name":"Admin Test"}'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'mesul@test.local',     '{"full_name":"Mesul Mudur Test"}'),
  ('cccccccc-0000-0000-0000-000000000001', 'op1@test.local',       '{"full_name":"Operasyon 1"}'),
  ('cccccccc-0000-0000-0000-000000000002', 'op2@test.local',       '{"full_name":"Operasyon 2"}'),
  ('dddddddd-0000-0000-0000-000000000001', 'profilsiz@test.local', '{"full_name":"Profilsiz"}');
update public.profiles set role = 'admin'       where id = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.profiles set role = 'mesul_mudur' where id = 'bbbbbbbb-0000-0000-0000-000000000001';
delete from public.profiles where id = 'dddddddd-0000-0000-0000-000000000001';
set role authenticated;

\echo '=== T1 operasyon mal kabul: URN-001 L-100 100 adet A-01 (beklenen: beklemede, bakiye değişmez)'
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000001', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000001', p_type => 'giris',
  p_product_id => (select id from products where code = 'URN-001'),
  p_lot_no => 'L-100', p_expiry_date => date '2027-06-30',
  p_to_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 100, p_note => 'sevk irsaliyesi 1');

\echo '=== T2 mesul müdür mal kabul: L-100 50 adet A-01 (beklenen: onaylandi, bakiye 50)'
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000002', p_type => 'giris',
  p_product_id => (select id from products where code = 'URN-001'),
  p_lot_no => 'L-100', p_expiry_date => date '2027-06-30',
  p_to_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 50, p_note => 'mesul giriş');

\echo '=== T3 operasyon: aynı lot farklı SKT (beklenen: reddedilir)'
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000001', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000003', p_type => 'giris',
  p_product_id => (select id from products where code = 'URN-001'),
  p_lot_no => 'L-100', p_expiry_date => date '2028-01-01',
  p_to_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 10, p_note => null);

\echo '=== T4 admin stok girişi (beklenen: yetkisiz)'
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000004', p_type => 'giris',
  p_product_id => (select id from products where code = 'URN-001'),
  p_lot_no => 'L-100', p_expiry_date => date '2027-06-30',
  p_to_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 5, p_note => null);

\echo '=== T5 operasyon kontrollü ürün girişi (beklenen: reddedilir)'
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000001', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000005', p_type => 'giris',
  p_product_id => (select id from products where code = 'URN-002'),
  p_lot_no => 'K-1', p_expiry_date => date '2027-06-30',
  p_to_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 10, p_note => null);

\echo '=== T6 operasyon soğuk ürünü oda sıcaklığı rafına (beklenen: reddedilir)'
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000006', p_type => 'giris',
  p_product_id => (select id from products where code = 'URN-003'),
  p_lot_no => 'V-1', p_expiry_date => date '2027-12-31',
  p_to_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 10, p_note => null);

\echo '=== T7 operasyon sevkiyat: L-100 30 adet A-01 çıkış (beklenen: beklemede, bakiye 50 kalır)'
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000007', p_type => 'cikis',
  p_lot_id => (select id from lots where lot_no = 'L-100'),
  p_from_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 30, p_note => 'sipariş 77');

\echo '=== T8 başka operasyon sevkiyat: 30 adet (beklenen: beklemede, stok 50 olduğu için kabul edilir)'
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000002', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000008', p_type => 'cikis',
  p_lot_id => (select id from lots where lot_no = 'L-100'),
  p_from_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 30, p_note => 'sipariş 78');

\echo '=== T9 operasyon transfer (beklenen: yetkisiz)'
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000001', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000009', p_type => 'transfer',
  p_lot_id => (select id from lots where lot_no = 'L-100'),
  p_from_location_id => (select id from locations where code = 'A-01'),
  p_to_location_id => (select id from locations where code = 'A-02'),
  p_quantity => 5, p_note => null);

\echo '=== T10 operasyon sayım düzeltmesi (beklenen: yetkisiz)'
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000010', p_type => 'duzeltme',
  p_lot_id => (select id from lots where lot_no = 'L-100'),
  p_from_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 1, p_note => 'sayım');

\echo '=== T11 admin bildirim kararı (beklenen: yalnızca mesul müdür)'
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select public.decide_movement(
  (select id from stock_movements where request_id = 'f0000000-0000-0000-0000-000000000001'), 'onay', 'deneme');

\echo '=== T12 mesul onay: T7 sevkiyatı (beklenen: onaylandi, bakiye 20)'
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false);
select public.decide_movement(
  (select id from stock_movements where request_id = 'f0000000-0000-0000-0000-000000000007'), 'onay', 'sevk onaylandı');

\echo '=== T13 mesul onay: T8 sevkiyatı, stok artık yetersiz (beklenen: reddedildi, bakiye 20)'
select public.decide_movement(
  (select id from stock_movements where request_id = 'f0000000-0000-0000-0000-000000000008'), 'onay', 'sevk onaylandı');

\echo '=== T14 mesul onay: T1 mal kabul (beklenen: onaylandi, bakiye 120)'
select public.decide_movement(
  (select id from stock_movements where request_id = 'f0000000-0000-0000-0000-000000000001'), 'onay', 'irsaliye kontrol edildi');

\echo '=== T15 aynı bildirim tekrar onaylanmak istendi (beklenen: zaten sonuçlanmış)'
select public.decide_movement(
  (select id from stock_movements where request_id = 'f0000000-0000-0000-0000-000000000001'), 'onay', 'tekrar');

\echo '=== T16 operasyon mal kabul: L-200 40 adet (beklenen: beklemede)'
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000001', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000016', p_type => 'giris',
  p_product_id => (select id from products where code = 'URN-001'),
  p_lot_no => 'L-200', p_expiry_date => date '2027-06-30',
  p_to_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 40, p_note => 'hatalı irsaliye');

\echo '=== T17 mesul red, gerekçesiz (beklenen: gerekçe zorunlu)'
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false);
select public.decide_movement(
  (select id from stock_movements where request_id = 'f0000000-0000-0000-0000-000000000016'), 'red', null);

\echo '=== T18 mesul red, gerekçeli (beklenen: reddedildi, L-200 bakiyesi yok)'
select public.decide_movement(
  (select id from stock_movements where request_id = 'f0000000-0000-0000-0000-000000000016'), 'red', 'Yanlış irsaliye');

\echo '=== T19 mesul SKT kısa lot girişi L-EXP 10 adet A-02 (beklenen: onaylandi)'
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000019', p_type => 'giris',
  p_product_id => (select id from products where code = 'URN-001'),
  p_lot_no => 'L-EXP', p_expiry_date => date '2027-06-30',
  p_to_location_id => (select id from locations where code = 'A-02'),
  p_quantity => 10, p_note => 'imha testi için');

\echo '=== T20 süre geçti simülasyonu: L-EXP SKT geçmişe alınır (süper kullanıcı)'
reset role;
update public.lots set expiry_date = date '2026-01-01' where lot_no = 'L-EXP';
set role authenticated;

\echo '=== T21 operasyon geçmiş SKT ürünü sevk etmek ister (beklenen: reddedilir)'
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000001', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000021', p_type => 'cikis',
  p_lot_id => (select id from lots where lot_no = 'L-EXP'),
  p_from_location_id => (select id from locations where code = 'A-02'),
  p_quantity => 5, p_note => 'sipariş 90');

\echo '=== T22 mesul imha, açıklamasız (beklenen: açıklama zorunlu)'
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000022', p_type => 'imha',
  p_lot_id => (select id from lots where lot_no = 'L-EXP'),
  p_from_location_id => (select id from locations where code = 'A-02'),
  p_quantity => 10, p_note => null);

\echo '=== T23 mesul imha, açıklamalı (beklenen: onaylandi, L-EXP bakiyesi 0)'
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000023', p_type => 'imha',
  p_lot_id => (select id from lots where lot_no = 'L-EXP'),
  p_from_location_id => (select id from locations where code = 'A-02'),
  p_quantity => 10, p_note => 'SKT geçmiş, tutanak 12');

\echo '=== T24 mesul soğuk zincir mal kabul SOG-01 50 adet (beklenen: onaylandi)'
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000024', p_type => 'giris',
  p_product_id => (select id from products where code = 'URN-003'),
  p_lot_no => 'V-1', p_expiry_date => date '2027-12-31',
  p_to_location_id => (select id from locations where code = 'SOG-01'),
  p_quantity => 50, p_note => 'soğuk zincir girişi');

\echo '=== T25 soğuk ürünü SOG-01 -> A-01 transfer (beklenen: saklama uyuşmuyor)'
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000025', p_type => 'transfer',
  p_lot_id => (select id from lots where lot_no = 'V-1'),
  p_from_location_id => (select id from locations where code = 'SOG-01'),
  p_to_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 5, p_note => null);

\echo '=== T26 mesul transfer: L-100 A-01 -> A-02 20 adet (beklenen: onaylandi, A-01=100, A-02=20)'
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000026', p_type => 'transfer',
  p_lot_id => (select id from lots where lot_no = 'L-100'),
  p_from_location_id => (select id from locations where code = 'A-01'),
  p_to_location_id => (select id from locations where code = 'A-02'),
  p_quantity => 20, p_note => 'raf düzeni');

\echo '=== T27 aynı konuma transfer (beklenen: aynı olamaz)'
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000027', p_type => 'transfer',
  p_lot_id => (select id from lots where lot_no = 'L-100'),
  p_from_location_id => (select id from locations where code = 'A-01'),
  p_to_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 5, p_note => null);

\echo '=== T28 mesul sayım eksiği: A-02 -5, açıklamalı (beklenen: onaylandi, A-02=15)'
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000028', p_type => 'duzeltme',
  p_lot_id => (select id from lots where lot_no = 'L-100'),
  p_from_location_id => (select id from locations where code = 'A-02'),
  p_quantity => 5, p_note => 'Sayım farkı: eksik');

\echo '=== T29 mesul sayım fazlası: A-02 +3, açıklamalı (beklenen: onaylandi, A-02=18)'
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000029', p_type => 'duzeltme',
  p_lot_id => (select id from lots where lot_no = 'L-100'),
  p_to_location_id => (select id from locations where code = 'A-02'),
  p_quantity => 3, p_note => 'Sayım farkı: fazla');

\echo '=== T30 admin operasyon kullanıcısını pasifleştirir (beklenen: 1 satır)'
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
update public.profiles set is_active = false where id = 'cccccccc-0000-0000-0000-000000000002' returning full_name;

\echo '=== T31 pasif kullanıcı mal kabul dener (beklenen: aktif değil)'
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000002', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000031', p_type => 'giris',
  p_product_id => (select id from products where code = 'URN-001'),
  p_lot_no => 'L-100', p_expiry_date => date '2027-06-30',
  p_to_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 5, p_note => null);

\echo '=== T32 profili olmayan kullanıcı sevkiyat dener (beklenen: aktif değil veya profili yok, kaydedilir)'
select set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-000000000001', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000032', p_type => 'cikis',
  p_lot_id => (select id from lots where lot_no = 'L-100'),
  p_from_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 1, p_note => null);

\echo '=== T33 aynı talep tekrar gönderildi (beklenen: duplicate true)'
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false);
select public.submit_movement(
  p_request_id => 'f0000000-0000-0000-0000-000000000002', p_type => 'giris',
  p_product_id => (select id from products where code = 'URN-001'),
  p_lot_no => 'L-100', p_expiry_date => date '2027-06-30',
  p_to_location_id => (select id from locations where code = 'A-01'),
  p_quantity => 50, p_note => 'mesul giriş');

\echo '=== T34 operasyon tabloya doğrudan yazmaya çalışır (beklenen: permission denied)'
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000001', false);
insert into public.stock_movements (request_id, movement_type, product_id, lot_id, to_location_id, quantity, requested_by)
values (gen_random_uuid(), 'giris', (select id from products where code = 'URN-001'),
  (select id from lots where lot_no = 'L-100'), (select id from locations where code = 'A-01'), 999,
  'cccccccc-0000-0000-0000-000000000001');
update public.stock_balances set quantity = 99999;

\echo '=== T35 operasyon denetim kayıtlarını görür mü? (beklenen: 0)'
select count(*) as operasyon_gorur from public.rejected_attempts;

\echo '=== T36 mesul denetim kayıtlarını görür mü? (beklenen: > 0)'
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false);
select count(*) as mesul_gorur from public.rejected_attempts;

\echo '=== T37 mesul ürün kartı güncelleyebilir mi? (beklenen: 0 satır, yalnız admin)'
update public.products set min_stock = 999 where code = 'URN-001' returning code;

\echo '=== T38 admin ürün kartı günceller (beklenen: 1 satır)'
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
update public.products set min_stock = 150 where code = 'URN-001' returning code;

\echo '=== T39 mesul başkasının rolünü değiştirmeye çalışır (beklenen: 0 satır)'
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false);
update public.profiles set role = 'admin' where id = 'cccccccc-0000-0000-0000-000000000001' returning id;

\echo '=== T40 operasyon yalnızca kendi profilini görür (beklenen: 1 satır)'
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000001', false);
select full_name, role from public.profiles;

\echo '=== T41 kritik stok (URN-001 toplam, min 150 olduğu için listede beklenir)'
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false);
select code, total_quantity, min_stock from public.critical_stock;

\echo '=== DENETİM (süper kullanıcı): durum dağılımı'
reset role;
select status, count(*) from public.stock_movements group by status order by status;

\echo '=== DENETİM (süper kullanıcı): bakiye toplamı ile onaylı hareketler (eşit olmalı)'
select
  (select coalesce(sum(quantity), 0) from public.stock_balances) as bakiye_toplami,
  (select coalesce(sum(quantity), 0) from public.stock_movements where status = 'onaylandi' and movement_type = 'giris')
  - (select coalesce(sum(quantity), 0) from public.stock_movements where status = 'onaylandi' and movement_type in ('cikis', 'imha', 'iade'))
  + (select coalesce(sum(quantity), 0) from public.stock_movements where status = 'onaylandi' and movement_type = 'duzeltme' and to_location_id is not null)
  - (select coalesce(sum(quantity), 0) from public.stock_movements where status = 'onaylandi' and movement_type = 'duzeltme' and from_location_id is not null)
  as onayli_hareketlerden;

\echo '=== DENETİM: engellenen işlemler'
select movement_type, reason from public.rejected_attempts order by id;
