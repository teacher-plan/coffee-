-- 015: تقرير إغلاق اليوم — يوم العمل من 4:00 فجراً حتى 4:00 فجر اليوم التالي (المقهى يغلق 1:00 ص)
create or replace function public.day_close_report(p_day date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_day date := coalesce(p_day, ((now() at time zone 'Asia/Muscat') - interval '4 hours')::date);
  v_from timestamptz := (v_day + time '04:00') at time zone 'Asia/Muscat';
  v_to   timestamptz := (v_day + 1 + time '04:00') at time zone 'Asia/Muscat';
  r jsonb;
begin
  if coalesce(public.staff_role(), '') not in ('admin','accountant') then raise exception 'غير مصرح'; end if;
  with t as (select * from public.orders where created_at >= v_from and created_at < v_to),
       ok as (select * from t where status <> 'cancelled'),
       paid as (select * from ok where payment_status = 'paid')
  select jsonb_build_object(
    'day', v_day,
    'sales',     (select coalesce(sum(total),0) from paid),
    'orders',    (select count(*) from ok),
    'avg',       (select round(coalesce(avg(total),0), 3) from paid),
    'cash',      (select coalesce(sum(total),0) from paid where payment_method = 'cash'),
    'card',      (select coalesce(sum(total),0) from paid where payment_method = 'card'),
    'transfer',  (select coalesce(sum(total),0) from paid where payment_method = 'transfer'),
    'cash_n',    (select count(*) from paid where payment_method = 'cash'),
    'card_n',    (select count(*) from paid where payment_method = 'card'),
    'transfer_n',(select count(*) from paid where payment_method = 'transfer'),
    'unpaid_n',  (select count(*) from ok where payment_status = 'unpaid'),
    'unpaid',    (select coalesce(sum(total),0) from ok where payment_status = 'unpaid'),
    'cancelled_n', (select count(*) from t where status = 'cancelled'),
    'cancelled', (select coalesce(sum(total),0) from t where status = 'cancelled'),
    'dine_in_n', (select count(*) from ok where order_type = 'dine_in'),
    'car_n',     (select count(*) from ok where order_type = 'car'),
    'first_at',  (select min(created_at) from ok),
    'last_at',   (select max(created_at) from ok),
    'busiest_h', (select extract(hour from created_at at time zone 'Asia/Muscat')::int from ok group by 1 order by count(*) desc, 1 limit 1),
    'busiest_n', (select count(*) from ok group by extract(hour from created_at at time zone 'Asia/Muscat') order by count(*) desc limit 1),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'qty', q) order by q desc), '[]')
              from (select i.item_name n, sum(i.qty) q from public.order_items i join ok on ok.id = i.order_id
                     group by 1 order by 2 desc limit 5) x)
  ) into r;
  return r;
end $$;
revoke all on function public.day_close_report(date) from public, anon;
grant execute on function public.day_close_report(date) to authenticated;
