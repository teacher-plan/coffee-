-- =====================================================================
-- إنشاء حساب المدير الأول من صفحة الدخول
-- يعمل مرة واحدة فقط: عندما لا يوجد أي مدير في النظام
-- =====================================================================

-- هل يوجد مدير؟ (تظهر صفحة الدخول خيار "إنشاء حساب المدير" فقط إذا لم يوجد)
create or replace function public.has_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where role = 'admin' and active)
$$;

-- المستخدم المسجّل حالياً يصبح المدير، بشرط عدم وجود مدير مسبقاً
create or replace function public.claim_first_admin(p_full_name text) returns void
language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً'; end if;
  perform pg_advisory_xact_lock(hashtext('claim_first_admin'));
  if exists (select 1 from public.staff where role = 'admin') then
    raise exception 'يوجد مدير للنظام بالفعل';
  end if;
  select email into v_email from auth.users where id = auth.uid();
  insert into public.staff (user_id, email, full_name, role)
  values (auth.uid(), v_email, coalesce(nullif(trim(p_full_name), ''), 'المدير'), 'admin')
  on conflict (user_id) do update set role = 'admin', active = true, full_name = excluded.full_name;
end $$;

grant execute on function public.has_admin() to anon, authenticated;
revoke all on function public.claim_first_admin(text) from public, anon;
grant execute on function public.claim_first_admin(text) to authenticated;
