-- 006: operasyon rolune transfer ve sayim duzeltmesi yetkisi verir.
-- Operasyon talepleri beklemede kalir, mesul mudur onayi gerekir.
-- Imha ve iade yalnizca mesul mudurde kalir. Supabase SQL Editor'da calistirilir.
create or replace function public.allowed_roles_for(p_type public.movement_type)
returns public.user_role[]
language sql
immutable
as $function$
  select case p_type
    when 'giris'    then array['operasyon', 'mesul_mudur']::public.user_role[]
    when 'cikis'    then array['operasyon', 'mesul_mudur']::public.user_role[]
    when 'transfer' then array['operasyon', 'mesul_mudur']::public.user_role[]
    when 'duzeltme' then array['operasyon', 'mesul_mudur']::public.user_role[]
    else array['mesul_mudur']::public.user_role[]
  end
$function$;
