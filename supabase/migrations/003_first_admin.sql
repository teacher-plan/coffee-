-- =====================================================================
-- تعيين أول مدير للنظام (مرة واحدة)
-- 1) أنشئ حسابك من Supabase > Authentication > Users > Add user (فعّل Auto Confirm User)
-- 2) غيّر البريد في السطر الأخير إلى بريدك ثم شغّل هذا الملف
-- بعدها يمكنك إضافة باقي الموظفين من لوحة الإدارة > الموظفون
-- =====================================================================
insert into public.staff (user_id, email, full_name, role)
select id, email, 'المدير', 'admin' from auth.users
where lower(email) = lower('ضع_بريدك_هنا@example.com')
on conflict (user_id) do update set role = 'admin', active = true;
