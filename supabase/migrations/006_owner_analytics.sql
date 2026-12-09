-- =====================================================================
-- لوحة المالك: أوقات مراحل الطلب، من حصّل الدفع، سجل النشاط، والتحليلات
-- =====================================================================

-- ---------- أوقات مراحل الطلب ومن حصّل المبلغ ----------
alter table public.orders add column if not exists preparing_at timestamptz;
alter table public.orders add column if not exists ready_at     timestamptz;
alter table public.orders add column if not exists delivered_at timestamptz;
alter table public.orders add column if not exists cancelled_at timestamptz;
alter table public.orders add column if not exists paid_by      uuid references auth.users(id) on delete set null;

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
  if new.payment_status = 'paid' and old.payment_status <> 'paid' then
    new.paid_at := now(); new.paid_by := auth.uid();
  end if;
  if new.payment_status = 'unpaid' then new.paid_at := null; new.payment_method := null; new.paid_by := null; end if;
  if new.status is distinct from old.status then
    case new.status
      when 'preparing' then new.preparing_at := coalesce(new.preparing_at, now());
      when 'ready'     then new.ready_at     := coalesce(new.ready_at, now());
      when 'delivered' then new.delivered_at := coalesce(new.delivered_at, now()); new.ready_at := coalesce(new.ready_at, now());
      when 'cancelled' then new.cancelled_at := now();
      else null;
    end case;
  end if;
  return new;
end $$;

-- ---------- سجل النشاط ----------
create table if not exists public.activity_log (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor      uuid,
  actor_name text,
  kind       text not null,      -- payment / cancel / delete / price / stock / menu / settings / staff / refund
  severity   text not null default 'info' check (severity in ('info','warn','alert')),
  message    text not null
);
create index if not exists activity_log_time_idx on public.activity_log (created_at desc);
alter table public.activity_log enable row level security;
drop policy if exists activity_read on public.activity_log;
create policy activity_read on public.activity_log for select
  using (coalesce(public.staff_role(), '') in ('admin','accountant'));

create or replace function public.log_activity(p_kind text, p_message text, p_severity text default 'info') returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.activity_log (actor, actor_name, kind, severity, message)
  values (auth.uid(),
          coalesce((select full_name from public.staff where user_id = auth.uid()), case when auth.uid() is null then 'النظام' else 'مستخدم' end),
          p_kind, p_severity, p_message);
end $$;
revoke all on function public.log_activity(text, text, text) from public, anon, authenticated;

create or replace function public.trg_orders_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare pm text;
begin
  if tg_op = 'DELETE' then
    perform public.log_activity('delete', format('حذف الطلب #%s بتاريخ %s بقيمة %s ر.ع.', old.order_no, old.business_date, old.total), 'alert');
    return old;
  end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    perform public.log_activity('cancel', format('إلغاء الطلب #%s (%s ر.ع.)%s', new.order_no, new.total,
      coalesce(' — السبب: ' || new.cancel_reason, '')), 'warn');
  end if;
  if new.payment_status = 'paid' and old.payment_status <> 'paid' then
    pm := case new.payment_method when 'cash' then 'نقداً' when 'card' then 'بطاقة' when 'transfer' then 'تحويل' else '' end;
    perform public.log_activity('payment', format('تحصيل %s ر.ع. %s للطلب #%s', new.total, pm, new.order_no));
  elsif new.payment_status = 'unpaid' and old.payment_status = 'paid' then
    perform public.log_activity('refund', format('إلغاء تحصيل الطلب #%s (%s ر.ع.)', new.order_no, new.total), 'alert');
  end if;
  return new;
end $$;
drop trigger if exists orders_activity on public.orders;
create trigger orders_activity after update or delete on public.orders
  for each row execute function public.trg_orders_activity();

create or replace function public.trg_items_activity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity('menu', format('إضافة صنف جديد: %s بسعر %s ر.ع.', new.name, new.price));
  elsif tg_op = 'DELETE' then
    perform public.log_activity('menu', format('حذف الصنف: %s', old.name), 'warn');
    return old;
  else
    if new.price is distinct from old.price then
      perform public.log_activity('price', format('تغيير سعر %s من %s إلى %s ر.ع.', new.name, old.price, new.price), 'warn');
    end if;
    if new.available is distinct from old.available then
      perform public.log_activity('stock', format('%s: %s', new.name, case when new.available then 'أصبح متوفراً' else 'نفد' end));
    end if;
    if new.active is distinct from old.active then
      perform public.log_activity('menu', format('%s: %s', new.name, case when new.active then 'ظاهر في المنيو' else 'مخفي من المنيو' end));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists items_activity on public.menu_items;
create trigger items_activity after insert or update or delete on public.menu_items
  for each row execute function public.trg_items_activity();

create or replace function public.trg_settings_activity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.accepting_orders is distinct from old.accepting_orders then
    perform public.log_activity('settings', case when new.accepting_orders then 'تشغيل استقبال الطلبات' else 'إيقاف استقبال الطلبات' end, 'warn');
  end if;
  if new.vat_percent is distinct from old.vat_percent then
    perform public.log_activity('settings', format('تغيير الضريبة من %s%% إلى %s%%', old.vat_percent, new.vat_percent), 'warn');
  end if;
  return new;
end $$;
drop trigger if exists settings_activity on public.settings;
create trigger settings_activity after update on public.settings
  for each row execute function public.trg_settings_activity();

create or replace function public.trg_staff_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  if tg_op = 'INSERT' then
    perform public.log_activity('staff', format('إضافة موظف: %s (%s)', new.full_name, new.role), 'warn');
  elsif tg_op = 'DELETE' then
    perform public.log_activity('staff', format('حذف الموظف: %s', old.full_name), 'alert'); return old;
  else
    if new.role is distinct from old.role then
      perform public.log_activity('staff', format('تغيير دور %s من %s إلى %s', new.full_name, old.role, new.role), 'alert');
    end if;
    if new.active is distinct from old.active then
      perform public.log_activity('staff', format('%s: %s', new.full_name, case when new.active then 'تفعيل الحساب' else 'إيقاف الحساب' end), 'warn');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists staff_activity on public.staff;
create trigger staff_activity after insert or update or delete on public.staff
  for each row execute function public.trg_staff_activity();

-- =====================================================================
-- التحليلات لفترة، مع المقارنة بالفترة السابقة المساوية لها
-- =====================================================================
create or replace function public.analytics_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_days int := (p_to - p_from) + 1;
  r jsonb;
begin
  if coalesce(public.staff_role(), '') not in ('admin','accountant') then raise exception 'غير مصرح'; end if;
  with
  o_all as (select * from public.orders where business_date between p_from - v_days and p_to),
  cur   as (select * from o_all where business_date between p_from and p_to),
  prev  as (select * from o_all where business_date < p_from),
  paid  as (select * from cur  where payment_status = 'paid' and status <> 'cancelled'),
  ppaid as (select * from prev where payment_status = 'paid' and status <> 'cancelled'),
  lines as (select i.*, p.created_at as o_time from public.order_items i join paid p on p.id = i.order_id)
  select jsonb_build_object(
    'days', v_days,
    'kpi', jsonb_build_object(
      'sales',        (select coalesce(sum(total),0) from paid),
      'orders',       (select count(*) from paid),
      'avg',          (select coalesce(round(avg(total),3),0) from paid),
      'items',        (select coalesce(sum(qty),0) from lines),
      'all_orders',   (select count(*) from cur),
      'cancelled',    (select count(*) from cur where status = 'cancelled'),
      'cancelled_amount', (select coalesce(sum(total),0) from cur where status = 'cancelled'),
      'unpaid',       (select coalesce(sum(total),0) from cur where payment_status = 'unpaid' and status <> 'cancelled'),
      'unpaid_orders',(select count(*) from cur where payment_status = 'unpaid' and status <> 'cancelled'),
      'vat',          (select coalesce(sum(vat_amount),0) from paid),
      'customers',    (select count(distinct customer_phone) from cur where customer_phone is not null)),
    'prev', jsonb_build_object(
      'sales',  (select coalesce(sum(total),0) from ppaid),
      'orders', (select count(*) from ppaid),
      'avg',    (select coalesce(round(avg(total),3),0) from ppaid),
      'items',  (select coalesce(sum(i.qty),0) from public.order_items i join ppaid p on p.id = i.order_id),
      'cancelled', (select count(*) from prev where status = 'cancelled'),
      'all_orders', (select count(*) from prev)),
    'by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'amount', a, 'count', c) order by d), '[]')
                 from (select business_date d, sum(total) a, count(*) c from paid group by 1) x),
    'by_hour', (select coalesce(jsonb_agg(jsonb_build_object('h', h, 'count', c, 'amount', a) order by h), '[]')
                 from (select extract(hour from created_at at time zone 'Asia/Muscat')::int h, count(*) c, sum(total) a
                         from paid group by 1) x),
    'heat', (select coalesce(jsonb_agg(jsonb_build_object('dow', dw, 'h', h, 'count', c)), '[]')
               from (select extract(dow from created_at at time zone 'Asia/Muscat')::int dw,
                            extract(hour from created_at at time zone 'Asia/Muscat')::int h, count(*) c
                       from paid group by 1, 2) x),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'qty', q, 'amount', a) order by a desc), '[]')
                      from (select coalesce(c.name, 'أخرى') n, sum(l.qty) q, sum(l.line_total) a
                              from lines l left join public.menu_items m on m.id = l.item_id
                              left join public.categories c on c.id = m.category_id group by 1) x),
    'by_type', (select coalesce(jsonb_object_agg(order_type, jsonb_build_object('count', c, 'amount', a)), '{}')
                  from (select order_type, count(*) c, sum(total) a from paid group by 1) x),
    'by_payment', (select coalesce(jsonb_object_agg(payment_method, jsonb_build_object('count', c, 'amount', a)), '{}')
                     from (select payment_method, count(*) c, sum(total) a from paid group by 1) x),
    'top_items', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'qty', q, 'amount', a) order by q desc, a desc), '[]')
                    from (select item_name n, sum(qty) q, sum(line_total) a from lines group by 1 order by 2 desc, 3 desc limit 10) x),
    'top_revenue', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'qty', q, 'amount', a) order by a desc), '[]')
                    from (select item_name n, sum(qty) q, sum(line_total) a from lines group by 1 order by 3 desc limit 10) x),
    'slow_items', (select coalesce(jsonb_agg(m.name order by m.sort_order), '[]')
                     from public.menu_items m
                    where m.active and not exists (select 1 from lines l where l.item_id = m.id)),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'count', c, 'amount', a, 'cash', cash, 'card', card, 'transfer', tr) order by a desc), '[]')
                from (select coalesce(s.full_name, 'غير معروف') n, count(*) c, sum(p.total) a,
                             sum(p.total) filter (where p.payment_method = 'cash') cash,
                             sum(p.total) filter (where p.payment_method = 'card') card,
                             sum(p.total) filter (where p.payment_method = 'transfer') tr
                        from paid p left join public.staff s on s.user_id = p.paid_by group by 1) x),
    'timing', (select jsonb_build_object(
                 'to_ready_avg', round(avg(extract(epoch from (ready_at - created_at)) / 60)::numeric, 1),
                 'to_ready_max', round(max(extract(epoch from (ready_at - created_at)) / 60)::numeric, 1),
                 'to_deliver_avg', round(avg(extract(epoch from (delivered_at - created_at)) / 60)::numeric, 1),
                 'measured', count(ready_at),
                 'late', count(*) filter (where ready_at - created_at > interval '15 minutes'))
               from cur where status <> 'cancelled'),
    'cancel_reasons', (select coalesce(jsonb_agg(jsonb_build_object('reason', rsn, 'count', c) order by c desc), '[]')
                         from (select coalesce(nullif(trim(cancel_reason), ''), 'بدون سبب') rsn, count(*) c
                                 from cur where status = 'cancelled' group by 1) x),
    'customers', jsonb_build_object(
       'with_phone', (select count(distinct customer_phone) from cur where customer_phone is not null),
       'returning',  (select count(*) from (select customer_phone from cur where customer_phone is not null
                                              group by 1 having count(*) > 1) x),
       'top', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'phone', ph, 'count', c, 'amount', a) order by a desc), '[]')
                 from (select max(customer_name) n, customer_phone ph, count(*) c, sum(total) a
                         from paid where customer_phone is not null group by 2 order by 4 desc limit 5) x))
  ) into r;
  return r;
end $$;

-- =====================================================================
-- الوضع الآن (اليوم بتوقيت مسقط) لشاشة "الآن"
-- =====================================================================
create or replace function public.live_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'Asia/Muscat')::date;
  v_now_t time := (now() at time zone 'Asia/Muscat')::time;
  r jsonb;
begin
  if coalesce(public.staff_role(), '') not in ('admin','accountant') then raise exception 'غير مصرح'; end if;
  with t as (select * from public.orders where business_date = v_today),
       y as (select * from public.orders where business_date = v_today - 1
               and (created_at at time zone 'Asia/Muscat')::time <= v_now_t),
       w as (select * from public.orders where business_date = v_today - 7
               and (created_at at time zone 'Asia/Muscat')::time <= v_now_t)
  select jsonb_build_object(
    'today', v_today,
    'sales',      (select coalesce(sum(total),0) from t where payment_status = 'paid' and status <> 'cancelled'),
    'sales_y',    (select coalesce(sum(total),0) from y where payment_status = 'paid' and status <> 'cancelled'),
    'sales_w',    (select coalesce(sum(total),0) from w where payment_status = 'paid' and status <> 'cancelled'),
    'orders',     (select count(*) from t where status <> 'cancelled'),
    'orders_y',   (select count(*) from y where status <> 'cancelled'),
    'new',        (select count(*) from public.orders where status = 'new'),
    'preparing',  (select count(*) from public.orders where status = 'preparing'),
    'ready',      (select count(*) from public.orders where status = 'ready'),
    'late',       (select count(*) from public.orders where status in ('new','preparing') and created_at < now() - interval '15 minutes'),
    'cancelled',  (select count(*) from t where status = 'cancelled'),
    'unpaid_delivered', (select count(*) from t where status = 'delivered' and payment_status = 'unpaid'),
    'unpaid_amount',    (select coalesce(sum(total),0) from t where status <> 'cancelled' and payment_status = 'unpaid'),
    'cash',       (select coalesce(sum(total),0) from t where payment_status = 'paid' and status <> 'cancelled' and payment_method = 'cash'),
    'card',       (select coalesce(sum(total),0) from t where payment_status = 'paid' and status <> 'cancelled' and payment_method = 'card'),
    'transfer',   (select coalesce(sum(total),0) from t where payment_status = 'paid' and status <> 'cancelled' and payment_method = 'transfer'),
    'prep_avg',   (select round(avg(extract(epoch from (ready_at - created_at)) / 60)::numeric, 1) from t where ready_at is not null),
    'service_open', (select count(*) from public.service_requests where status = 'open'),
    'out_of_stock', (select coalesce(jsonb_agg(name order by name), '[]') from public.menu_items where active and not available),
    'accepting',  (select accepting_orders from public.settings where id = 1),
    'by_hour',    (select coalesce(jsonb_agg(jsonb_build_object('h', h, 'amount', a, 'count', c) order by h), '[]')
                     from (select extract(hour from created_at at time zone 'Asia/Muscat')::int h, sum(total) a, count(*) c
                             from t where payment_status = 'paid' and status <> 'cancelled' group by 1) x),
    'recent',     (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
                     select o.order_no, o.order_type, o.table_label, o.car_plate, o.status, o.total, o.payment_status, o.created_at,
                            (select string_agg(i.qty || '× ' || i.item_name, '، ' order by i.id) from public.order_items i where i.order_id = o.id) items
                       from t o order by o.created_at desc limit 8) x),
    'top_today',  (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'qty', q) order by q desc), '[]')
                     from (select i.item_name n, sum(i.qty) q from public.order_items i join t on t.id = i.order_id
                            where t.status <> 'cancelled' group by 1 order by 2 desc limit 5) x)
  ) into r;
  return r;
end $$;

revoke all on function public.analytics_report(date, date) from public, anon;
grant execute on function public.analytics_report(date, date) to authenticated;
revoke all on function public.live_status() from public, anon;
grant execute on function public.live_status() to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'activity_log') then
    alter publication supabase_realtime add table public.activity_log;
  end if;
end $$;
