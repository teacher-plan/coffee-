// إشعارات الكاشير وهو خارج التطبيق (Web Push).
// تستدعيها قاعدة البيانات عند وصول طلب جديد، ثم كل 20 ثانية ما دام هناك طلب لم يُستلم،
// فيرنّ جهاز الكاشير مرة بعد مرة حتى يضغط «استلام الطلب».
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const HOOK = Deno.env.get("PUSH_HOOK_SECRET")!;
webpush.setVapidDetails("mailto:noreply@graos.invalid", Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.headers.get("x-hook-secret") !== HOOK) return new Response("forbidden", { status: 403 });

  // الطلبات الجديدة التي لم تُستلم بعد (آخر ساعة فقط، حتى لا يرنّ على طلبات منسية)
  const since = new Date(Date.now() - 3600e3).toISOString();
  const { data: orders } = await db.from("orders")
    .select("id, order_no, order_type, table_label, car_plate, car_color, total, order_items(qty, item_name)")
    .eq("status", "new").gte("created_at", since).order("created_at", { ascending: false });
  if (!orders?.length) return Response.json({ sent: 0 });

  const o = orders[0];
  const where = o.order_type === "car"
    ? `🚗 ${o.car_plate ?? ""}${o.car_color ? " — " + o.car_color : ""}`
    : `🪑 طاولة ${o.table_label ?? ""}`;
  const items = (o.order_items ?? []).map((i: any) => `${i.qty}× ${i.item_name}`).join("، ");
  const payload = JSON.stringify({
    title: orders.length === 1 ? `🔔 طلب جديد #${o.order_no}` : `🔔 ${orders.length} طلبات جديدة بانتظار الاستلام`,
    body: `${where}\n${items}\nالإجمالي: ${Number(o.total).toFixed(3)} ر.ع.`,
    url: "cashier.html",
  });

  // أجهزة الموظفين المفعّلين فقط (كاشير أو مدير)
  const { data: staff } = await db.from("staff").select("user_id").eq("active", true).in("role", ["admin", "cashier"]);
  const ids = (staff ?? []).map((r) => r.user_id);
  if (!ids.length) return Response.json({ sent: 0 });
  const { data: subs } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").in("user_id", ids);
  let sent = 0;
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload,
        { TTL: 60, urgency: "high" });
      sent++;
    } catch (e: any) {
      // اشتراك انتهى (أُلغي الإذن أو حُذف التطبيق): نحذفه
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
    }
  }));
  return Response.json({ sent, pending: orders.length });
});
