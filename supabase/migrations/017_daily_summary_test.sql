-- 017: زر «جرّب الآن» للملخص اليومي من لوحة المدير
create or replace function public.admin_test_daily_summary() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'غير مصرح'; end if;
  perform public.ping_daily_summary();
end $$;
revoke all on function public.admin_test_daily_summary() from public, anon;
grant execute on function public.admin_test_daily_summary() to authenticated;
