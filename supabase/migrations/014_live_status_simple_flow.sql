-- 014: صفحة «اليوم» للمدير: المتأخر = طلب جديد لم يُستلم منذ 5 دقائق، وإضافة «بانتظار الدفع»
CREATE OR REPLACE FUNCTION public.live_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    'late',       (select count(*) from public.orders where status = 'new' and created_at < now() - interval '5 minutes'),
    'late_oldest', (select order_no from public.orders where status = 'new' and created_at < now() - interval '5 minutes' order by created_at limit 1),
    'late_mins',  (select floor(extract(epoch from now() - min(created_at)) / 60)::int from public.orders where status = 'new' and created_at < now() - interval '5 minutes'),
    'awaiting_pay', (select count(*) from public.orders where status in ('preparing','ready') and payment_status = 'unpaid'),
    'awaiting_pay_amount', (select coalesce(sum(total),0) from public.orders where status in ('preparing','ready') and payment_status = 'unpaid'),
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
end $function$;
