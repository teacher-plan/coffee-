-- =====================================================================
-- نظام طلبات المقهى عبر QR — إنشاء قاعدة البيانات (التشغيل مرة واحدة)
-- الصق هذا الملف كاملاً في Supabase > SQL Editor ثم اضغط Run
-- =====================================================================

-- ---------- الإعدادات العامة (صف واحد فقط) ----------
create table if not exists public.settings (
  id                int primary key default 1 check (id = 1),
  cafe_name         text not null default 'مقهاي',
  phone             text,
  address           text,
  accepting_orders  boolean not null default true,
  dine_in_enabled   boolean not null default true,
  car_enabled       boolean not null default true,
  takeaway_enabled  boolean not null default true,
  vat_percent       numeric(5,2) not null default 0 check (vat_percent >= 0 and vat_percent <= 100),
  receipt_footer    text default 'شكراً لزيارتكم',
  site_url          text,
  updated_at        timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

-- ---------- الموظفون وأدوارهم ----------
-- admin = المدير (كل الصلاحيات) | accountant = المحاسب (التقارير فقط) | cashier = الكاشير
create table if not exists public.staff (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text,
  full_name  text not null,
  role       text not null check (role in ('admin','accountant','cashier')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- المنيو ----------
create table if not exists public.categories (
  id         bigint generated always as identity primary key,
  name       text not null,
  sort_order int  not null default 0,
  active     boolean not null default true
);

create table if not exists public.menu_items (
  id          bigint generated always as identity primary key,
  category_id bigint references public.categories(id) on delete set null,
  name        text not null,
  description text,
  price       numeric(10,3) not null check (price >= 0),
  image_url   text,
  available   boolean not null default true,   -- متوفر الآن / نفد
  active      boolean not null default true,   -- ظاهر في المنيو
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

-- ---------- الطاولات ----------
create table if not exists public.cafe_tables (
  id     bigint generated always as identity primary key,
  label  text not null unique,
  active boolean not null default true
);

-- ---------- الطلبات ----------
create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  order_no       int  not null,
  business_date  date not null default ((now() at time zone 'Asia/Muscat')::date),
  order_type     text not null check (order_type in ('dine_in','car','takeaway')),
  table_label    text,
  car_plate      text,
  car_color      text,
  customer_name  text,
  customer_phone text,
  notes          text,
  status         text not null default 'new'
                 check (status in ('new','preparing','ready','delivered','cancelled')),
  subtotal       numeric(10,3) not null default 0,
  vat_amount     numeric(10,3) not null default 0,
  total          numeric(10,3) not null default 0,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','paid')),
  payment_method text check (payment_method in ('cash','card','transfer')),
  paid_at        timestamptz,
  cancel_reason  text,
  handled_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (business_date, order_no)
);
create index if not exists orders_date_idx   on public.orders (business_date);
create index if not exists orders_status_idx on public.orders (status);

create table if not exists public.order_items (
  id         bigint generated always as identity primary key,
  order_id   uuid not null references public.orders(id) on delete cascade,
  item_id    bigint references public.menu_items(id) on delete set null,
  item_name  text not null,
  unit_price numeric(10,3) not null,
  qty        int not null check (qty > 0 and qty <= 50),
  line_total numeric(10,3) not null,
  notes      text
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- ---------- نداء النادل / طلب الحساب ----------
create table if not exists public.service_requests (
  id           bigint generated always as identity primary key,
  table_label  text not null,
  request_type text not null check (request_type in ('waiter','bill')),
  status       text not null default 'open' check (status in ('open','done')),
  created_at   timestamptz not null default now()
);

-- =====================================================================
-- دوال الصلاحيات
-- =====================================================================
create or replace function public.staff_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.staff where user_id = auth.uid() and active
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.staff_role() is not null, false)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.staff_role() = 'admin', false)
$$;

-- تحديث وقت التعديل تلقائياً
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();
-- حماية مبالغ الطلب: لا يستطيع أي موظف تعديل المبلغ أو رقم الطلب بعد إنشائه
create or replace function public.protect_order_amounts() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and coalesce(current_setting('app.placing_order', true), '') <> '1' and (
       new.subtotal is distinct from old.subtotal or new.vat_amount is distinct from old.vat_amount
    or new.total is distinct from old.total or new.order_no is distinct from old.order_no
    or new.business_date is distinct from old.business_date or new.created_at is distinct from old.created_at) then
    raise exception 'لا يمكن تعديل مبلغ الطلب أو رقمه';
  end if;
  new.handled_by := coalesce(auth.uid(), new.handled_by);
  if new.payment_status = 'paid' and old.payment_status <> 'paid' then new.paid_at := now(); end if;
  if new.payment_status = 'unpaid' then new.paid_at := null; new.payment_method := null; end if;
  return new;
end $$;
drop trigger if exists orders_protect on public.orders;
create trigger orders_protect before update on public.orders
  for each row execute function public.protect_order_amounts();

drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before update on public.settings
  for each row execute function public.touch_updated_at();

-- =====================================================================
-- إرسال الطلب من المنيو (الأسعار تُحسب في الخادم، لا يمكن التلاعب بها)
-- p_items: [{"item_id":1,"qty":2,"notes":"بدون سكر"}, ...]
-- =====================================================================
create or replace function public.place_order(
  p_order_type     text,
  p_items          jsonb,
  p_table_label    text default null,
  p_car_plate      text default null,
  p_car_color      text default null,
  p_customer_name  text default null,
  p_customer_phone text default null,
  p_notes          text default null
) returns table (order_id uuid, order_no int, total numeric)
language plpgsql security definer set search_path = public as $$
declare
  s        public.settings;
  v_date   date := (now() at time zone 'Asia/Muscat')::date;
  v_no     int;
  v_id     uuid;
  v_sub    numeric(10,3) := 0;
  v_vat    numeric(10,3);
  v_line   jsonb;
  v_item   public.menu_items;
  v_qty    int;
begin
  select * into s from public.settings where id = 1;
  if not s.accepting_orders then
    raise exception 'المقهى لا يستقبل طلبات حالياً';
  end if;

  if p_order_type = 'dine_in' then
    if not s.dine_in_enabled then raise exception 'الطلب من الطاولة غير متاح حالياً'; end if;
    if not exists (select 1 from public.cafe_tables t where t.label = p_table_label and t.active) then
      raise exception 'رقم الطاولة غير صحيح';
    end if;
  elsif p_order_type = 'car' then
    if not s.car_enabled then raise exception 'الطلب من السيارة غير متاح حالياً'; end if;
    if coalesce(trim(p_car_plate), '') = '' then raise exception 'يرجى إدخال رقم لوحة السيارة'; end if;
  elsif p_order_type = 'takeaway' then
    if not s.takeaway_enabled then raise exception 'الطلب السفري غير متاح حالياً'; end if;
  else
    raise exception 'نوع الطلب غير صحيح';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'السلة فارغة أو غير صحيحة';
  end if;

  -- رقم طلب يومي متسلسل (قفل لمنع تكرار الرقم عند الطلبات المتزامنة)
  perform pg_advisory_xact_lock(hashtext('order_no_' || v_date::text));
  select coalesce(max(o.order_no), 0) + 1 into v_no
    from public.orders o where o.business_date = v_date;

  insert into public.orders (order_no, business_date, order_type, table_label, car_plate, car_color,
                             customer_name, customer_phone, notes)
  values (v_no, v_date, p_order_type,
          case when p_order_type = 'dine_in' then p_table_label end,
          case when p_order_type = 'car' then left(trim(p_car_plate), 30) end,
          case when p_order_type = 'car' then left(trim(p_car_color), 30) end,
          left(nullif(trim(p_customer_name), ''), 60),
          left(nullif(trim(p_customer_phone), ''), 20),
          left(nullif(trim(p_notes), ''), 300))
  returning id into v_id;

  for v_line in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_line->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 50 then
      raise exception 'الكمية غير صحيحة';
    end if;
    select * into v_item from public.menu_items m
      where m.id = (v_line->>'item_id')::bigint and m.active and m.available;
    if not found then
      raise exception 'أحد الأصناف لم يعد متوفراً، يرجى تحديث الصفحة';
    end if;
    insert into public.order_items (order_id, item_id, item_name, unit_price, qty, line_total, notes)
    values (v_id, v_item.id, v_item.name, v_item.price, v_qty, v_item.price * v_qty,
            left(nullif(trim(v_line->>'notes'), ''), 150));
    v_sub := v_sub + v_item.price * v_qty;
  end loop;

  v_vat := round(v_sub * s.vat_percent / 100, 3);
  perform set_config('app.placing_order', '1', true);
  update public.orders o set subtotal = v_sub, vat_amount = v_vat, total = v_sub + v_vat
   where o.id = v_id;

  return query select v_id, v_no, (v_sub + v_vat)::numeric;
end $$;

-- =====================================================================
-- متابعة الطلب من جهة الزبون (بمعرّف الطلب فقط)
-- =====================================================================
create or replace function public.get_order_status(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', o.id, 'order_no', o.order_no, 'status', o.status, 'order_type', o.order_type,
    'table_label', o.table_label, 'car_plate', o.car_plate, 'total', o.total,
    'subtotal', o.subtotal, 'vat_amount', o.vat_amount, 'payment_status', o.payment_status,
    'created_at', o.created_at, 'cancel_reason', o.cancel_reason,
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'name', i.item_name, 'qty', i.qty, 'line_total', i.line_total, 'notes', i.notes) order by i.id)
              from public.order_items i where i.order_id = o.id), '[]'::jsonb))
  from public.orders o where o.id = p_order_id
$$;

-- =====================================================================
-- نداء النادل / طلب الحساب من الطاولة
-- =====================================================================
create or replace function public.call_service(p_table_label text, p_type text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_type not in ('waiter','bill') then raise exception 'نوع الطلب غير صحيح'; end if;
  if not exists (select 1 from public.cafe_tables t where t.label = p_table_label and t.active) then
    raise exception 'رقم الطاولة غير صحيح';
  end if;
  -- لا نكرر الطلب إذا كان هناك نداء مفتوح لنفس الطاولة
  if not exists (select 1 from public.service_requests r
                  where r.table_label = p_table_label and r.request_type = p_type and r.status = 'open') then
    insert into public.service_requests (table_label, request_type) values (p_table_label, p_type);
  end if;
end $$;

-- =====================================================================
-- تقرير المبيعات (للمدير والمحاسب)
-- المبيعات = الطلبات المدفوعة وغير الملغاة
-- =====================================================================
create or replace function public.sales_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if coalesce(public.staff_role(), '') not in ('admin','accountant') then
    raise exception 'غير مصرح';
  end if;
  with o as (
    select * from public.orders
     where business_date between p_from and p_to
  ), paid as (
    select * from o where payment_status = 'paid' and status <> 'cancelled'
  )
  select jsonb_build_object(
    'total_sales',    (select coalesce(sum(total), 0) from paid),
    'total_vat',      (select coalesce(sum(vat_amount), 0) from paid),
    'paid_orders',    (select count(*) from paid),
    'all_orders',     (select count(*) from o),
    'cancelled',      (select count(*) from o where status = 'cancelled'),
    'unpaid_amount',  (select coalesce(sum(total), 0) from o where payment_status = 'unpaid' and status <> 'cancelled'),
    'unpaid_orders',  (select count(*) from o where payment_status = 'unpaid' and status <> 'cancelled'),
    'avg_order',      (select coalesce(round(avg(total), 3), 0) from paid),
    'by_payment',     (select coalesce(jsonb_object_agg(payment_method, amt), '{}'::jsonb)
                         from (select payment_method, sum(total) amt from paid group by 1) x),
    'by_type',        (select coalesce(jsonb_object_agg(order_type, jsonb_build_object('count', c, 'amount', amt)), '{}'::jsonb)
                         from (select order_type, count(*) c, sum(total) amt from paid group by 1) x),
    'by_day',         (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'amount', amt, 'count', c) order by d), '[]'::jsonb)
                         from (select business_date d, sum(total) amt, count(*) c from paid group by 1) x),
    'top_items',      (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'qty', q, 'amount', amt) order by q desc), '[]'::jsonb)
                         from (select i.item_name n, sum(i.qty) q, sum(i.line_total) amt
                                 from public.order_items i join paid p on p.id = i.order_id
                                group by 1 order by 2 desc limit 10) x)
  ) into r;
  return r;
end $$;

-- =====================================================================
-- إضافة موظف بالبريد الإلكتروني (بعد إنشاء حسابه في Authentication)
-- =====================================================================
create or replace function public.admin_add_staff(p_email text, p_full_name text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  if not public.is_admin() then raise exception 'غير مصرح'; end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null then
    raise exception 'لا يوجد حساب بهذا البريد. أنشئه أولاً من Authentication > Users';
  end if;
  insert into public.staff (user_id, email, full_name, role)
  values (v_uid, lower(trim(p_email)), p_full_name, p_role)
  on conflict (user_id) do update set full_name = excluded.full_name, role = excluded.role, active = true;
end $$;

-- =====================================================================
-- سياسات الأمان (RLS)
-- =====================================================================
alter table public.settings         enable row level security;
alter table public.staff            enable row level security;
alter table public.categories       enable row level security;
alter table public.menu_items       enable row level security;
alter table public.cafe_tables      enable row level security;
alter table public.orders           enable row level security;
alter table public.order_items      enable row level security;
alter table public.service_requests enable row level security;

-- القراءة العامة للمنيو والإعدادات
drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select using (true);
drop policy if exists settings_admin on public.settings;
create policy settings_admin on public.settings for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories for select using (active or public.is_staff());
drop policy if exists categories_admin on public.categories;
create policy categories_admin on public.categories for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists items_read on public.menu_items;
create policy items_read on public.menu_items for select using (active or public.is_staff());
drop policy if exists items_admin on public.menu_items;
create policy items_admin on public.menu_items for all using (public.is_admin()) with check (public.is_admin());
-- الكاشير يستطيع تغيير التوفر فقط (نفد / متوفر) عبر دالة خاصة أدناه

drop policy if exists tables_read on public.cafe_tables;
create policy tables_read on public.cafe_tables for select using (active or public.is_staff());
drop policy if exists tables_admin on public.cafe_tables;
create policy tables_admin on public.cafe_tables for all using (public.is_admin()) with check (public.is_admin());

-- الموظفون: كل موظف يرى سجله، والمدير يرى ويعدّل الجميع
drop policy if exists staff_self on public.staff;
create policy staff_self on public.staff for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists staff_admin on public.staff;
create policy staff_admin on public.staff for all using (public.is_admin()) with check (public.is_admin());

-- الطلبات: الإنشاء فقط عبر place_order، والقراءة والتعديل للموظفين
drop policy if exists orders_staff_read on public.orders;
create policy orders_staff_read on public.orders for select using (public.is_staff());
drop policy if exists orders_staff_update on public.orders;
create policy orders_staff_update on public.orders for update
  using (public.staff_role() in ('admin','cashier')) with check (public.staff_role() in ('admin','cashier'));
drop policy if exists orders_admin_delete on public.orders;
create policy orders_admin_delete on public.orders for delete using (public.is_admin());

drop policy if exists order_items_staff_read on public.order_items;
create policy order_items_staff_read on public.order_items for select using (public.is_staff());

drop policy if exists service_staff_read on public.service_requests;
create policy service_staff_read on public.service_requests for select using (public.is_staff());
drop policy if exists service_staff_update on public.service_requests;
create policy service_staff_update on public.service_requests for update using (public.is_staff()) with check (public.is_staff());

-- تغيير توفر صنف من شاشة الكاشير
create or replace function public.set_item_available(p_item_id bigint, p_available boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.staff_role(), '') not in ('admin','cashier') then raise exception 'غير مصرح'; end if;
  update public.menu_items set available = p_available where id = p_item_id;
end $$;

-- صلاحيات تنفيذ الدوال
revoke all on function public.place_order(text, jsonb, text, text, text, text, text, text) from public;
grant execute on function public.place_order(text, jsonb, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.get_order_status(uuid) to anon, authenticated;
grant execute on function public.call_service(text, text) to anon, authenticated;
revoke all on function public.sales_report(date, date) from public, anon;
grant execute on function public.sales_report(date, date) to authenticated;
revoke all on function public.admin_add_staff(text, text, text) from public, anon;
grant execute on function public.admin_add_staff(text, text, text) to authenticated;
revoke all on function public.set_item_available(bigint, boolean) from public, anon;
grant execute on function public.set_item_available(bigint, boolean) to authenticated;

-- =====================================================================
-- التحديث اللحظي (Realtime) لشاشة الكاشير
-- =====================================================================
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'orders') then
    alter publication supabase_realtime add table public.orders;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'service_requests') then
    alter publication supabase_realtime add table public.service_requests;
  end if;
end $$;
