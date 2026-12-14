-- =========================================================
-- UYARI: YALNIZCA TEST PROJESİNDE ÇALIŞTIRIN.
-- Eczane deposu tablolarını, fonksiyonlarını, türlerini ve test verilerini siler.
-- Gerçek bir projede çalıştırmayın.
--
-- Ne zaman kullanılır: 001/002/003 dosyalarından biri hata verip projede
-- yarım kalmış nesneler varsa veya veritabanı sürümü değiştiyse.
-- Bu dosyadan sonra 001, 002, 003 sırayla baştan çalıştırılabilir.
-- =========================================================

drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user() cascade;

-- Fonksiyonlar (güncel sürüm)
drop function if exists public.submit_movement(uuid, public.movement_type, uuid, text, date, uuid, uuid, uuid, numeric, text) cascade;
drop function if exists public.decide_movement(uuid, text, text) cascade;
drop function if exists public.apply_movement(public.stock_movements) cascade;
drop function if exists public.check_common(public.movement_type, uuid, numeric) cascade;
drop function if exists public.allowed_roles_for(public.movement_type) cascade;
drop function if exists public.log_rejection(uuid, text, text) cascade;
drop function if exists public.app_user_role() cascade;

-- Eski sürüm kalıntıları (önceki denemelerden kalmış olabilir)
drop function if exists public.stock_in(uuid, uuid, text, date, uuid, numeric, text) cascade;
drop function if exists public.stock_out(uuid, uuid, uuid, numeric, text) cascade;
drop function if exists public.stock_transfer(uuid, uuid, uuid, uuid, numeric, text) cascade;
drop function if exists public.stock_adjust(uuid, uuid, uuid, numeric, text) cascade;
drop function if exists public.check_movement_common(uuid, numeric) cascade;

drop view if exists public.critical_stock;

drop table if exists
  public.rejected_attempts,
  public.stock_movements,
  public.stock_balances,
  public.lots,
  public.products,
  public.locations,
  public.warehouses,
  public.profiles
cascade;

drop type if exists public.movement_status;
drop type if exists public.movement_type;
drop type if exists public.user_role;
drop type if exists public.storage_type;
