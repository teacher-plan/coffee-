-- 011: إشعارات الكاشير وهو خارج التطبيق (Web Push) + رنين متكرر حتى يُستلم الطلب
-- يتطلب سراً في الخزنة باسم push_hook_secret (يُضاف يدوياً، لا يُحفظ في المستودع)
create extension if not exists pg_net;
create extension if not exists pg_cron;

create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  p256dh     text not null,
  auth       text not null,
  user_id    uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_own_insert on public.push_subscriptions;
create policy push_own_insert on public.push_subscriptions for insert to authenticated
  with check (public.is_staff() and user_id = auth.uid());
drop policy if exists push_own_update on public.push_subscriptions;
create policy push_own_update on public.push_subscriptions for update to authenticated
  using (user_id = auth.uid()) with check (public.is_staff() and user_id = auth.uid());
drop policy if exists push_own_select on public.push_subscriptions;
create policy push_own_select on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
drop policy if exists push_own_delete on public.push_subscriptions;
create policy push_own_delete on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- استدعاء دالة الإرسال
create or replace function public.ping_cashier_push() returns void
language plpgsql security definer set search_path = public as $$
declare v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_hook_secret';
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://ybkyfsojencqfcctvaib.supabase.co/functions/v1/notify-order',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', v_secret),
    body := '{}'::jsonb, timeout_milliseconds := 5000);
end $$;
revoke all on function public.ping_cashier_push() from public, anon, authenticated;

-- فوراً عند وصول طلب جديد
create or replace function public.trg_order_push() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.ping_cashier_push(); return null; end $$;
drop trigger if exists order_push on public.orders;
create trigger order_push after insert on public.orders for each row execute function public.trg_order_push();

-- ثم كل 20 ثانية ما دام هناك طلب جديد لم يُستلم (آخر ساعة)
select cron.unschedule('cashier-push-reminder') where exists (select 1 from cron.job where jobname = 'cashier-push-reminder');
select cron.schedule('cashier-push-reminder', '20 seconds', $$
  select public.ping_cashier_push() where exists (
    select 1 from public.orders where status = 'new'
      and created_at > now() - interval '1 hour' and created_at < now() - interval '15 seconds');
$$);
