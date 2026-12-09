-- 010: حسابات الموظفين باسم مستخدم وكلمة مرور ينشئها المدير مباشرة (بدون بريد ولا رسائل تأكيد)
-- اسم المستخدم يُحفظ داخلياً كبريد شكلي: username@staff.graos (لا تُرسل إليه أي رسائل)
alter table public.staff add column if not exists username text;
create unique index if not exists staff_username_key on public.staff (lower(username));

create or replace function public.admin_create_staff(p_username text, p_password text, p_full_name text, p_role text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare v_uid uuid := gen_random_uuid(); v_user text := lower(trim(p_username)); v_email text;
begin
  if not public.is_admin() then raise exception 'غير مصرح'; end if;
  if v_user !~ '^[a-z0-9][a-z0-9._-]{2,29}$' then
    raise exception 'اسم المستخدم: 3 إلى 30 حرفاً إنجليزياً أو أرقاماً (مثل ali أو cashier1)';
  end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'كلمة المرور 6 أحرف على الأقل'; end if;
  if coalesce(trim(p_full_name), '') = '' then raise exception 'أدخل اسم الموظف'; end if;
  if p_role not in ('admin','accountant','cashier') then raise exception 'الدور غير صحيح'; end if;
  v_email := v_user || '@staff.graos';
  if exists (select 1 from public.staff where lower(username) = v_user)
     or exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'اسم المستخدم مستخدم مسبقاً، اختر اسماً آخر';
  end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current,
    reauthentication_token, phone_change, phone_change_token)
  values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
    crypt(p_password, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', trim(p_full_name)), now(), now(),
    '', '', '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_uid, v_uid::text, 'email',
    jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true), null, now(), now());
  insert into public.staff (user_id, email, username, full_name, role)
  values (v_uid, v_email, v_user, trim(p_full_name), p_role);
  return v_uid;
end $$;

create or replace function public.admin_set_staff_password(p_user_id uuid, p_password text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then raise exception 'غير مصرح'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'كلمة المرور 6 أحرف على الأقل'; end if;
  if not exists (select 1 from public.staff where user_id = p_user_id) then raise exception 'الموظف غير موجود'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now() where id = p_user_id;
  perform public.log_activity('staff', 'تم تعيين كلمة مرور جديدة للموظف ' ||
    coalesce((select full_name from public.staff where user_id = p_user_id), ''), 'warn');
end $$;

revoke all on function public.admin_create_staff(text, text, text, text) from public, anon;
revoke all on function public.admin_set_staff_password(uuid, text) from public, anon;
grant execute on function public.admin_create_staff(text, text, text, text) to authenticated;
grant execute on function public.admin_set_staff_password(uuid, text) to authenticated;

-- المدير الحالي: اسم المستخدم admin (بريده الشكلي يتحول إلى admin@staff.graos، وكلمة المرور كما هي)
do $$ declare v_uid uuid; begin
  select user_id into v_uid from public.staff where lower(email) = 'admin@graos.om';
  if v_uid is not null then
    update auth.users set email = 'admin@staff.graos', updated_at = now() where id = v_uid;
    update auth.identities set identity_data = identity_data || jsonb_build_object('email', 'admin@staff.graos')
      where user_id = v_uid and provider = 'email';
    update public.staff set email = 'admin@staff.graos', username = 'admin' where user_id = v_uid;
  end if;
end $$;
