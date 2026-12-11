// إشعارات Web Push: رنين الطلبات لجهاز الكاشير، والملخص اليومي لجهاز المدير.
// تستدعيها قاعدة البيانات عند وصول طلب جديد، ثم كل 20 ثانية ما دام هناك طلب لم يُستلم،
// فيرنّ جهاز الكاشير مرة بعد مرة حتى يضغط «استلام الطلب».
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";
// @ts-ignore: ملف JavaScript عادي
import { carEn } from "./car-en.js";

const HOOK = Deno.env.get("PUSH_HOOK_SECRET")!;
webpush.setVapidDetails("mailto:noreply@graos.invalid", Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.headers.get("x-hook-secret") !== HOOK) return new Response("forbidden", { status: 403 });
  const body = await req.json().catch(() => ({}));
  if (body?.mode === "daily") return dailySummary();

  // الطلبات الجديدة التي لم تُستلم بعد (آخر ساعة فقط، حتى لا يرنّ على طلبات منسية)
  const since = new Date(Date.now() - 3600e3).toISOString();
  const { data: orders } = await db.from("orders")
    .select("id, order_no, order_type, table_label, car_plate, car_color, total, order_items(qty, item_name)")
    .eq("status", "new").gte("created_at", since).order("created_at", { ascending: false });
  if (!orders?.length) return Response.json({ sent: 0 });

  const o = orders[0];
  const where = o.order_type === "car"
    ? `🚗 ${o.car_plate ?? ""}${o.car_color ? " — " + o.car_color : ""}\n🚗 ${carEn(o)}`
    : `🪑 طاولة ${o.table_label ?? ""}`;
  const items = (o.order_items ?? []).map((i: any) => `${i.qty}× ${i.item_name}`).join("، ");
  const payload = JSON.stringify({
    title: orders.length === 1 ? `🔔 طلب جديد #${o.order_no}` : `🔔 ${orders.length} طلبات جديدة بانتظار الاستلام`,
    body: `${where}\n${items}\nالإجمالي: ${Number(o.total).toFixed(3)} ر.ع.`,
    url: "cashier.html",
  });

  const sent = await sendTo("orders", ["admin", "cashier"], payload, 60);
  return Response.json({ sent, pending: orders.length });
});

// الإرسال لأجهزة الموظفين المفعّلين فقط، حسب نوع الاشتراك
async function sendTo(kind: string, roles: string[], payload: string, ttl: number) {
  const { data: staff } = await db.from("staff").select("user_id").eq("active", true).in("role", roles);
  const ids = (staff ?? []).map((r) => r.user_id);
  if (!ids.length) return 0;
  const { data: subs } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("kind", kind).in("user_id", ids);
  let sent = 0;
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload,
        { TTL: ttl, urgency: "high" });
      sent++;
    } catch (e: any) {
      // اشتراك انتهى (أُلغي الإذن أو حُذف التطبيق): نحذفه
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
    }
  }));
  return sent;
}

// الملخص اليومي: يُرسل 1:30 ص عن يوم العمل المنتهي (4 فجراً إلى 4 فجراً)
async function dailySummary() {
  const { data: r, error } = await db.rpc("_day_close_data", {});
  if (error || !r) return Response.json({ error: error?.message ?? "no data" }, { status: 500 });
  const omr = (n: number) => Number(n || 0).toFixed(3) + " ر.ع.";
  const n = Number(r.orders);
  const word = n === 1 ? "طلب واحد" : n === 2 ? "طلبين" : n <= 10 ? `${n} طلبات` : `${n} طلباً`;
  const lines = n
    ? [`بعتَ ${omr(r.sales)} من ${word}`,
       `💵 نقداً ${omr(r.cash)} · 💳 بطاقة ${omr(r.card)} · 📲 تحويل ${omr(r.transfer)}`,
       ...(r.top?.[0] ? [`⭐ الأكثر طلباً: ${r.top[0].name} (${r.top[0].qty})`] : []),
       ...(Number(r.unpaid_n) ? [`⚠️ ${r.unpaid_n} طلب لم يُسجَّل دفعه (${omr(r.unpaid)})`] : [])]
    : ["لم تكن هناك طلبات اليوم."];
  const payload = JSON.stringify({
    title: "📋 ملخص اليوم — غراوس", body: lines.join("\n"),
    url: `admin.html#close=${r.day}`, tag: "graos-daily", sticky: false,
  });
  const sent = await sendTo("daily", ["admin", "accountant"], payload, 6 * 3600);
  return Response.json({ sent, day: r.day });
}
