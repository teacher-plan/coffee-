-- =====================================================================
-- رقم الهاتف إلزامي (قابل للتشغيل والإيقاف من الإعدادات) + التحقق من صحته
-- =====================================================================
alter table public.settings add column if not exists require_phone boolean not null default true;
update public.settings set require_phone = true where id = 1;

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
  v_phone  text;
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

  -- رقم الهاتف: يُوحَّد إلى 8 أرقام عُمانية (يقبل الأرقام العربية والمفتاح 968)
  v_phone := translate(coalesce(p_customer_phone, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789');
  v_phone := regexp_replace(v_phone, '[^0-9]', '', 'g');
  v_phone := regexp_replace(v_phone, '^(00968|968)', '');
  if v_phone = '' then
    v_phone := null;
    if s.require_phone then raise exception 'يرجى إدخال رقم الهاتف'; end if;
  elsif v_phone !~ '^[279][0-9]{7}$' then
    raise exception 'رقم الهاتف غير صحيح، أدخل 8 أرقام مثل 9XXXXXXX';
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
          v_phone,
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
