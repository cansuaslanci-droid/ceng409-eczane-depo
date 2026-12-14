-- =========================================================
-- Eczane Deposu Stok Takip
-- 003: Test verisi (tamamen sahte, gerçek ürün veya hasta bilgisi içermez)
-- 002 dosyasından sonra çalıştırın.
--
-- Test kullanıcıları Supabase panelinden (Authentication > Users > Add user)
-- oluşturulur. Profil otomatik gelir (rol: operasyon). Rol atamak için:
--   update public.profiles set role = 'admin'       where id = '<uuid>';
--   update public.profiles set role = 'mesul_mudur' where id = '<uuid>';
-- =========================================================

insert into public.warehouses (code, name) values
  ('EDP-01', 'Test Eczane Deposu');

insert into public.locations (warehouse_id, code, storage_type)
select w.id, v.code, v.storage_type::public.storage_type
from public.warehouses w
cross join (values
  ('A-01',   'oda_sicakligi'),
  ('A-02',   'oda_sicakligi'),
  ('SOG-01', 'soguk_zincir')
) as v(code, storage_type)
where w.code = 'EDP-01';

insert into public.products (code, name, unit, storage_requirement, is_controlled, min_stock) values
  ('URN-001', 'Örnek Ağrı Kesici 500 mg (test)', 'kutu', 'oda_sicakligi', false, 10),
  ('URN-002', 'Örnek Kontrollü İlaç (test)',     'kutu', 'oda_sicakligi', true,   5),
  ('URN-003', 'Örnek Aşı (test)',                'adet', 'soguk_zincir',  false, 20);
