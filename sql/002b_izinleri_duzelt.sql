-- =========================================================
-- 002b: Tablo izinleri
-- Yeni Supabase projelerinde tablo izinleri otomatik verilmiyor.
-- "permission denied for table ..." hatasını alıyorsanız bu dosyayı çalıştırın.
-- Bu dosya 002'den sonra, idempotent olarak çalışır (tekrar çalıştırmak zararsızdır).
-- Satır bazlı erişimi RLS politikaları ayrıca sınırlar. Bu dosya yalnızca tablo düzeyinde izin verir.
-- =========================================================

grant usage on schema public to authenticated;

-- Okuma: hangi satırların görüneceğine RLS politikaları karar verir
grant select on all tables in schema public to authenticated;
grant select on public.critical_stock to authenticated;

-- Tanım tabloları: yazma izni var, ama RLS yalnızca admin'e izin verir
grant insert, update on public.warehouses, public.locations, public.products to authenticated;

-- Profil güncelleme: RLS yalnızca admin'e izin verir
grant update on public.profiles to authenticated;

-- Stok tabloları (lots, stock_balances, stock_movements, rejected_attempts) için yazma izni verilmez.
-- Yazma yalnızca submit_movement ve decide_movement fonksiyonlarıyla yapılır.
