-- 012: إنشاء رابط كاشير جديد يُخرج الأجهزة القديمة ويلغي اشتراكات إشعاراتها
create or replace function public.admin_rotate_cashier_key(p_user_id uuid, p_password text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then raise exception 'غير مصرح'; end if;
  if length(coalesce(p_password, '')) < 20 then raise exception 'المفتاح قصير'; end if;
  if not exists (select 1 from public.staff where user_id = p_user_id and role = 'cashier') then
    raise exception 'حساب الكاشير غير موجود';
  end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now() where id = p_user_id;
  delete from auth.refresh_tokens where user_id = p_user_id::text;
  delete from auth.sessions where user_id = p_user_id;
  delete from public.push_subscriptions where user_id = p_user_id;
  perform public.log_activity('staff', 'تم إنشاء رابط كاشير جديد وإخراج الأجهزة القديمة', 'warn');
end $$;
revoke all on function public.admin_rotate_cashier_key(uuid, text) from public, anon;
grant execute on function public.admin_rotate_cashier_key(uuid, text) to authenticated;

-- الموظف المعطَّل لا يستقبل إشعارات
create or replace function public.trg_staff_push_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.active then delete from public.push_subscriptions where user_id = new.user_id; end if;
  return null;
end $$;
drop trigger if exists staff_push_cleanup on public.staff;
create trigger staff_push_cleanup after update of active on public.staff
  for each row execute function public.trg_staff_push_cleanup();
