-- 013: صلاحيات الموظف تتطلب أن تكون جلسة التوكن ما زالت قائمة،
-- فإلغاء الجلسات (مثل تجديد رابط الكاشير) يوقف التوكنات القديمة فوراً بدل انتظار انتهائها
create or replace function public.staff_role() returns text
language sql stable security definer set search_path = public as $$
  select st.role from public.staff st
  where st.user_id = auth.uid() and st.active
    and exists (select 1 from auth.sessions s
                where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.user_id = auth.uid())
$$;
