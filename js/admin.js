// لوحة المالك: الآن، التحليلات، سجل الطلبات، سجل النشاط، وإدارة المقهى
let me, settings, tab = 'live', cats = [], items = [], lastOrders = [], liveTimer = null, liveT = null, logKind = '';
const isAdmin = () => me.role === 'admin';
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const hourLabel = h => (h % 12 || 12) + (h < 12 ? 'ص' : 'م');

async function init() {
  me = await requireRole(['admin', 'accountant']);
  settings = await loadSettings();
  document.getElementById('cafeName').textContent = settings.cafe_name + ' — الإدارة';
  document.getElementById('who').textContent = me.full_name + ' (' + ROLE_LABELS[me.role] + ')';
  if (!isAdmin()) { document.querySelectorAll('[data-admin]').forEach(b => b.remove()); document.getElementById('acceptBox').classList.add('hidden'); }
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab));
  document.querySelectorAll('#presets button').forEach(b => b.onclick = () => setPreset(b.dataset.p));
  ['dFrom', 'dTo'].forEach(id => document.getElementById(id).onchange = () =>
    document.querySelectorAll('#presets button').forEach(x => x.classList.remove('active')));
  document.querySelectorAll('#logKinds button').forEach(b => b.onclick = () => {
    document.querySelectorAll('#logKinds button').forEach(x => x.classList.remove('active'));
    b.classList.add('active'); logKind = b.dataset.k; loadActivity();
  });
  document.getElementById('acceptToggle').onchange = toggleAccepting;
  setPreset('7', false);
  // تحديث لحظي لشاشة "الآن" وسجل النشاط
  sb.channel('owner')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => liveRefresh())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, () => liveRefresh())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_log' }, () => { if (tab === 'activity') loadActivity(); })
    .subscribe();
  setInterval(() => { if (tab === 'live') loadLive(); }, 30000);
  showTab('live');
  renderDaily();
  // فتح تقرير الإغلاق من إشعار الملخص اليومي
  const fromNote = () => { const m = location.hash.match(/^#close(?:=(\d{4}-\d{2}-\d{2}))?$/); if (m) { history.replaceState(null, '', location.pathname); showTab('live'); openCloseReport(m[1] || workDay()); } };
  window.addEventListener('hashchange', fromNote); fromNote();
}
function liveRefresh() { if (tab !== 'live') return; clearTimeout(liveT); liveT = setTimeout(loadLive, 500); }

// 4 أقسام رئيسية، وبعضها فيه صفحات فرعية
const GROUPS = {
  live: [['live', 'اليوم']],
  sales: [['analytics', '📊 ملخص المبيعات'], ['orders', '🧾 كل الطلبات']],
  menu: [['menu', 'المنيو']],
  settings: [['settings', '🏪 بيانات المقهى'], ['tables', '🔳 الطاولات و QR'], ['activity', '🔔 سجل النشاط']],
};
const groupOf = t => Object.keys(GROUPS).find(g => GROUPS[g].some(([x]) => x === t));

function showTab(t) {
  if (GROUPS[t]) t = GROUPS[t][0][0];
  tab = t;
  const g = groupOf(t), sub = document.getElementById('subtabs');
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === g));
  sub.classList.toggle('hidden', GROUPS[g].length < 2);
  sub.innerHTML = GROUPS[g].map(([x, l]) => `<button class="${x === t ? 'active' : ''}" onclick="showTab('${x}')">${l}</button>`).join('');
  window.scrollTo({ top: 0 });
  document.querySelectorAll('main > section').forEach(s => s.classList.toggle('hidden', s.id !== 'tab-' + t));
  document.getElementById('rangeBox').classList.toggle('hidden', !['analytics', 'orders', 'activity'].includes(t));
  loadTab();
}

function setPreset(p, load = true) {
  if (p === 'custom') { document.getElementById('customRange').classList.toggle('hidden'); return; }
  document.getElementById('customRange').classList.add('hidden');
  const today = muscatDate();
  let from = today, to = today;
  if (p === 'yesterday') from = to = addDays(today, -1);
  else if (p === '7') from = addDays(today, -6);
  else if (p === '30') from = addDays(today, -29);
  else if (p === 'month') from = today.slice(0, 8) + '01';
  document.getElementById('dFrom').value = from; document.getElementById('dTo').value = to;
  document.querySelectorAll('#presets button').forEach(b => b.classList.toggle('active', b.dataset.p === p));
  if (load) loadTab();
}

function range() {
  let f = document.getElementById('dFrom').value, t = document.getElementById('dTo').value;
  if (f > t) [f, t] = [t, f];
  return [f, t];
}

function loadTab() {
  ({ live: loadLive, analytics: loadAnalytics, orders: loadOrders, activity: loadActivity, menu: loadMenu,
     tables: loadTables, staff: loadStaff, settings: loadSettingsForm })[tab]();
}

// ======================= أدوات الرسم =======================
// نسبة التغيّر مقارنة بقيمة سابقة. lowerIsBetter للإلغاءات
function delta(cur, prev, label = 'عن الفترة السابقة', lowerIsBetter = false) {
  cur = Number(cur) || 0; prev = Number(prev) || 0;
  if (!prev && !cur) return `<div class="delta flat">— ${label}</div>`;
  if (!prev) return `<div class="delta up">▲ جديد ${label}</div>`;
  const pct = Math.round((cur - prev) / prev * 100);
  if (pct === 0) return `<div class="delta flat">= ${label}</div>`;
  const good = lowerIsBetter ? pct < 0 : pct > 0;
  return `<div class="delta ${good ? 'up' : 'down'}">${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% ${label}</div>`;
}
function tile(k, v, extra = '', cls = '') { return `<div class="tile ${cls}"><div class="k">${k}</div><div class="v num">${v}</div>${extra}</div>`; }

// أعمدة رأسية بلون واحد مع تلميح عند المرور
function bars(el, xel, data, labelEvery = 1) {
  const max = Math.max(...data.map(d => d.v), 0.001);
  el.innerHTML = data.map(d => `<div class="bar" data-tip="${esc(d.tip)}"><span style="height:${(d.v / max) * 100}%"></span></div>`).join('');
  xel.innerHTML = data.map((d, k) => `<div>${k % labelEvery === 0 ? esc(d.x) : ''}</div>`).join('');
  const tip = document.getElementById('tip');
  el.querySelectorAll('.bar').forEach(b => {
    b.onmousemove = e => { tip.textContent = b.dataset.tip; tip.style.left = e.clientX + 12 + 'px'; tip.style.top = e.clientY - 34 + 'px'; tip.classList.remove('hidden'); };
    b.onmouseleave = () => tip.classList.add('hidden');
    b.onclick = () => toast(b.dataset.tip);
  });
}
// أشرطة أفقية مع القيمة مكتوبة
function hbars(el, rows, fmt = v => omr(v), empty = 'لا توجد بيانات') {
  if (!rows.length) { el.innerHTML = `<div class="muted small">${empty}</div>`; return; }
  const max = Math.max(...rows.map(r => Number(r.v)), 0.001);
  el.innerHTML = rows.map(r => `<div class="hb"><span>${esc(r.label)}</span><div class="track"><div class="fill" style="width:${Number(r.v) / max * 100}%"></div></div>
    <span class="val num">${fmt(r.v)}${r.extra ? ` <small class="muted">${r.extra}</small>` : ''}</span></div>`).join('');
}
const HEAT = ['#f7f0e7', '#ead6c2', '#d2ad8c', '#b07c55', '#7d4e30', '#3a281f'];

// ======================= الآن =======================
const nOrders = n => n === 1 ? 'طلب واحد' : n === 2 ? 'طلبان' : n <= 10 ? `${n} طلبات` : `${n} طلباً`;

async function loadLive() {
  const { data: r, error } = await sb.rpc('live_status');
  if (error) return toast(errMsg(error), 'error');
  const h = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Muscat', hour: 'numeric', hour12: false }));
  document.getElementById('greet').textContent = (h < 12 ? '☀️ صباح الخير' : '🌙 مساء الخير') + (me.full_name && me.full_name !== 'المدير' ? '، ' + me.full_name : '');
  document.getElementById('liveUpdated').textContent = 'محدّث تلقائياً · ' + fmtTime(new Date());

  // مفتاح فتح المقهى
  document.getElementById('acceptToggle').checked = r.accepting;
  document.getElementById('acceptBox').classList.toggle('off', !r.accepting);
  document.getElementById('acceptLabel').textContent = r.accepting ? '🟢 المقهى يستقبل الطلبات' : '🔴 الطلبات متوقفة';
  document.getElementById('acceptSub').textContent = r.accepting ? 'اضغط للإيقاف المؤقت' : 'اضغط لفتح الطلبات';

  // المبيعات بجملة واضحة
  const sales = Number(r.sales), y = Number(r.sales_y);
  document.getElementById('tSales').textContent = omr(sales);
  document.getElementById('tOrders').textContent = r.orders ? 'من ' + (r.orders === 2 ? 'طلبين' : nOrders(r.orders)) : 'لا طلبات بعد اليوم';
  const cmp = document.getElementById('tCompare');
  cmp.textContent = !sales && !y ? 'بداية يوم جديد ☕'
    : !y ? 'أمس في هذا الوقت لم يكن هناك مبيعات 👍'
    : sales > y * 1.05 ? 'أكثر من أمس في نفس الوقت 👍'
    : sales < y * 0.95 ? 'أقل من أمس في نفس الوقت' : 'مثل أمس تقريباً';
  document.getElementById('tPays').innerHTML = [['💵 نقداً', r.cash], ['💳 بطاقة', r.card], ['📲 تحويل', r.transfer]]
    .map(([l, v]) => `<div><small>${l}</small><b class="num">${omr(v)}</b></div>`).join('');

  // يحتاج انتباهك — يظهر فقط عند وجود شيء
  const al = [];
  if (!r.accepting) al.push(['⛔', '<b>الطلبات متوقفة</b> — الزبائن لا يستطيعون الطلب من المنيو الآن.']);
  if (r.late) al.push(['⏰', r.late === 1 ? `<b>طلب #${r.late_oldest} لم يُستلم منذ ${r.late_mins} دقائق</b> — نبّه الكاشير.` : `<b>${r.late} طلبات لم تُستلم</b>، أقدمها منذ ${r.late_mins} دقيقة — نبّه الكاشير.`]);
  if (r.service_open) al.push(['🙋', `<b>${r.service_open === 1 ? 'زبون ينادي' : r.service_open + ' نداءات'}</b> من الطاولات بانتظار الرد.`]);
  if (r.out_of_stock.length) al.push(['📦', `<b>نفد:</b> ${r.out_of_stock.map(esc).join('، ')}`]);
  if (r.cancelled >= 3) al.push(['✖', `<b>${r.cancelled} طلبات ملغاة اليوم</b> — أسبابها في الإعدادات ← سجل النشاط.`]);
  const card = document.getElementById('attnCard');
  card.classList.toggle('ok', !al.length);
  document.getElementById('attnTitle').textContent = al.length ? '⚠️ يحتاج انتباهك' : '✅ كل شيء تمام';
  document.getElementById('liveAlerts').innerHTML = al.length ? al.map(([i, t]) => `<li><span class="ic">${i}</span><span>${t}</span></li>`).join('')
    : '<li><span class="muted">لا يوجد ما يحتاج انتباهك الآن.</span></li>';

  // حقائق اليوم
  const busiest = [...r.by_hour].sort((a, b) => b.count - a.count)[0];
  const hr = x => { const a = hourLabel(x), b = hourLabel((x + 1) % 24); return `${a} – ${b}`; };
  const facts = [
    ['⭐', 'الأكثر طلباً اليوم', r.top_today[0] ? `${esc(r.top_today[0].name)} (${r.top_today[0].qty})` : 'لا يوجد بعد'],
    ['🕐', 'أكثر وقت زحمة', busiest ? `${hr(busiest.h)} (${nOrders(busiest.count)})` : 'لا يوجد بعد'],
    ['💵', 'بانتظار الدفع الآن', r.awaiting_pay ? `${nOrders(r.awaiting_pay)} — ${omr(r.awaiting_pay_amount)}` : 'لا يوجد'],
  ];
  document.getElementById('tFacts').innerHTML = facts.map(([i, k, v]) => `<div class="fact"><span class="fi">${i}</span><div><small>${k}</small><b>${v}</b></div></div>`).join('');

  // التفاصيل (مطوية)
  hbars(document.getElementById('liveTop'), r.top_today.map(x => ({ label: x.name, v: x.qty })), v => v + ' ×', 'لا طلبات اليوم بعد');
  document.getElementById('liveFeed').innerHTML = r.recent.map(o => `<div class="row-o"><span class="no num">${o.order_no}</span>
    <div style="flex:1;min-width:0"><div class="small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(o.items || '')}</div>
    <div class="small muted">${TYPE_LABELS[o.order_type]} ${esc(o.table_label || o.car_plate || '')} · ${fmtTime(o.created_at)}</div></div>
    <div style="text-align:left"><div class="num" style="font-weight:800">${omr(o.total)}</div><span class="badge ${o.status}">${STATUS_LABELS[o.status]}</span></div></div>`).join('')
    || '<div class="empty">لا طلبات اليوم بعد</div>';
  const map = Object.fromEntries(r.by_hour.map(x => [x.h, x]));
  bars(document.getElementById('liveHours'), document.getElementById('liveHoursX'),
    [...Array(24).keys()].map(h => ({ x: hourLabel(h), v: Number(map[h]?.amount || 0), tip: `${hourLabel(h)}: ${omr(map[h]?.amount || 0)} — ${map[h]?.count || 0} طلب` })), 3);
}

// ======================= تقرير إغلاق اليوم =======================
// يوم العمل من 4 فجراً إلى 4 فجراً، فطلبات ما بعد منتصف الليل تُحسب لنفس الليلة
const workDay = () => muscatDate(new Date(Date.now() - 4 * 3600e3));
let closeRep = null;

async function openCloseReport(day = workDay()) {
  const { data: r, error } = await sb.rpc('day_close_report', { p_day: day });
  if (error) return toast(errMsg(error), 'error');
  closeRep = r;
  const today = workDay(), yest = addDays(today, -1);
  const dayName = d => d === today ? 'اليوم' : d === yest ? 'أمس' : DAYS[new Date(d + 'T12:00:00Z').getUTCDay()];
  const ln = (k, v, cls = '') => `<div class="ln ${cls}"><span>${k}</span><b class="num">${v}</b></div>`;
  const hr = h => `${hourLabel(h)} – ${hourLabel((h + 1) % 24)}`;
  openModal(`<div class="row"><h2 style="margin:0">📋 تقرير الإغلاق</h2><span class="spacer"></span><button class="btn sm" onclick="closeModal()" aria-label="إغلاق">✕</button></div>
    <div class="rep-days tabs">
      <button class="${day === today ? 'active' : ''}" onclick="openCloseReport('${today}')">اليوم</button>
      <button class="${day === yest ? 'active' : ''}" onclick="openCloseReport('${yest}')">أمس</button>
      <input type="date" value="${day}" max="${today}" style="width:auto;flex:1" onchange="this.value && openCloseReport(this.value)">
    </div>
    <div class="rep">
      <div class="total"><span class="muted">${dayName(day)} ${day}</span><b>${omr(r.sales)}</b>
        <span>${r.orders ? 'من ' + nOrders(r.orders) + (r.avg > 0 ? ' · متوسط الطلب ' + omr(r.avg) : '') : 'لا توجد طلبات في هذا اليوم'}</span></div>
      ${ln(`💵 نقداً (${r.cash_n})`, omr(r.cash), 'key')}
      <div class="small muted" style="margin:-2px 0 6px">هذا المبلغ يجب أن يكون في الدرج.</div>
      ${ln(`💳 بطاقة (${r.card_n})`, omr(r.card))}
      ${ln(`📲 تحويل (${r.transfer_n})`, omr(r.transfer))}
      ${r.unpaid_n ? ln(`⚠️ لم يُسجَّل دفعها (${r.unpaid_n})`, omr(r.unpaid), 'warn') : ''}
      ${r.cancelled_n ? ln(`✖ ملغاة (${r.cancelled_n})`, omr(r.cancelled)) : ''}
      ${r.orders ? `<h4>عن اليوم</h4>
        ${ln('🪑 طاولات / 🚗 سيارات', `${r.dine_in_n} / ${r.car_n}`)}
        ${r.busiest_h != null ? ln('🕐 أكثر وقت زحمة', `${hr(r.busiest_h)} (${nOrders(r.busiest_n)})`) : ''}
        ${ln('⏱ أول طلب / آخر طلب', `${fmtTime(r.first_at)} / ${fmtTime(r.last_at)}`)}
        ${r.top.length ? `<h4>⭐ الأكثر طلباً</h4>` + r.top.map((x, i) => ln(`${i + 1}. ${esc(x.name)}`, x.qty + ' ×')).join('') : ''}` : ''}
    </div>
    ${r.unpaid_n ? '<p class="small" style="color:var(--bad);font-weight:700">يوجد طلبات لم يُسجَّل دفعها — راجعها مع الكاشير قبل الإغلاق.</p>' : ''}
    <div class="rep-acts">
      <button class="btn wa" onclick="shareCloseReport()">إرسال على واتساب</button>
      <button class="btn" onclick="copyCloseReport()">📋 نسخ</button>
      <button class="btn primary" onclick="downloadCloseReportPdf(this)">📄 ملف PDF</button>
      <button class="btn" onclick="printCloseReport()">🖨 طباعة</button>
      <button class="btn" onclick="closeModal()">إغلاق</button>
    </div>`);
}

function closeReportText() {
  const r = closeRep, L = [];
  L.push(`📋 تقرير إغلاق ${settings.cafe_name || 'المقهى'}`, `📅 ${DAYS[new Date(r.day + 'T12:00:00Z').getUTCDay()]} ${r.day}`, '');
  L.push(`💰 المبيعات: ${omr(r.sales)}`, `🧾 عدد الطلبات: ${r.orders}`, '');
  L.push(`💵 نقداً: ${omr(r.cash)} (${r.cash_n})`, `💳 بطاقة: ${omr(r.card)} (${r.card_n})`, `📲 تحويل: ${omr(r.transfer)} (${r.transfer_n})`);
  if (r.unpaid_n) L.push(`⚠️ لم يُسجَّل دفعها: ${omr(r.unpaid)} (${r.unpaid_n})`);
  if (r.cancelled_n) L.push(`✖ ملغاة: ${r.cancelled_n} (${omr(r.cancelled)})`);
  if (r.top.length) { L.push('', '⭐ الأكثر طلباً:'); r.top.slice(0, 3).forEach((x, i) => L.push(`${i + 1}. ${x.name} — ${x.qty}`)); }
  return L.join('\n');
}
function shareCloseReport() { window.open('https://wa.me/?text=' + encodeURIComponent(closeReportText()), '_blank'); }
function copyCloseReport() { navigator.clipboard.writeText(closeReportText()).then(() => toast('تم نسخ التقرير ✅', 'success'), () => toast('لم يتم النسخ', 'error')); }
function printCloseReport() {
  const w = window.open('', '_blank', 'width=380,height=640');
  if (!w) return toast('اسمح بالنوافذ المنبثقة للطباعة', 'error');
  w.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير الإغلاق</title>
    <style>@page{margin:0}body{font-family:Tahoma,sans-serif;width:72mm;margin:0 auto;padding:4mm 0;font-size:12px;white-space:pre-wrap;line-height:1.6}</style></head>
    <body>${esc(closeReportText())}<script>window.onload=()=>{window.print();setTimeout(()=>window.close(),300)}<\/script></body></html>`);
  w.document.close();
}

// ======================= الملخص اليومي على الجوال =======================
const pushKey = () => Uint8Array.from(atob(VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function dailyState() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return 'off';
  const { data } = await sb.from('push_subscriptions').select('kind').eq('endpoint', sub.endpoint).eq('kind', 'daily').maybeSingle();
  return data ? 'on' : 'off';
}
async function renderDaily() {
  const card = document.getElementById('dailyCard'); if (!card) return;
  if (!isAdmin()) { card.classList.add('hidden'); return; }
  const st = await dailyState().catch(() => 'off');
  card.classList.toggle('on', st === 'on');
  const ios = /iPhone|iPad/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches;
  document.getElementById('dailyTitle').textContent = st === 'on' ? '✅ ملخص اليوم مفعّل على هذا الجهاز' : 'ملخص اليوم على جوالك';
  document.getElementById('dailySub').textContent =
    st === 'on' ? 'يصلك كل ليلة 1:30 ص بعد الإغلاق.'
    : st === 'denied' ? 'الإشعارات محظورة لهذا الموقع — اسمح بها من إعدادات المتصفح ثم حاول مرة أخرى.'
    : st === 'unsupported' ? (ios ? 'على الآيفون: أضف اللوحة إلى الشاشة الرئيسية (مشاركة ← إضافة إلى الشاشة الرئيسية) وافتحها من هناك، ثم فعّل الملخص.' : 'هذا المتصفح لا يدعم الإشعارات. جرّب Chrome.')
    : 'يصلك إشعار كل ليلة 1:30 ص بعد الإغلاق: المبيعات والنقد والأكثر طلباً.';
  document.getElementById('dailyActs').innerHTML =
    st === 'on' ? `<button class="btn sm" onclick="testDaily()">جرّب الآن</button><button class="btn sm" onclick="dailyOff()">إيقاف</button>`
    : st === 'off' ? `<button class="btn primary" onclick="dailyOn()">تفعيل</button>` : '';
}
async function dailyOn() {
  try {
    if (await Notification.requestPermission() !== 'granted') { toast('لم يتم السماح بالإشعارات', 'error'); return renderDaily(); }
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushKey() });
    const j = sub.toJSON();
    const { error } = await sb.from('push_subscriptions').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_id: me.user_id, kind: 'daily' }, { onConflict: 'endpoint,kind' });
    if (error) throw error;
    toast('تم التفعيل ✅ سيصلك ملخص اليوم كل ليلة', 'success');
  } catch (e) { toast(errMsg(e), 'error'); }
  renderDaily();
}
async function dailyOff() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  // حذف اشتراك الملخص فقط، مع إبقاء رنين الطلبات إن كان الكاشير مفعّلاً على نفس الجهاز
  if (sub) await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint).eq('kind', 'daily');
  toast('تم إيقاف الملخص اليومي', 'success'); renderDaily();
}
async function testDaily() {
  const { error } = await sb.rpc('admin_test_daily_summary');
  if (error) return toast(errMsg(error), 'error');
  toast('أُرسل — سيصلك الإشعار خلال ثوانٍ', 'success');
}

async function toggleAccepting(e) {
  const v = e.target.checked;
  if (!v && !confirm('إيقاف استقبال الطلبات؟ لن يستطيع الزبائن الطلب من المنيو.')) { e.target.checked = true; return; }
  const { error } = await sb.from('settings').update({ accepting_orders: v }).eq('id', 1);
  if (error) { e.target.checked = !v; return toast(errMsg(error), 'error'); }
  toast(v ? 'المقهى يستقبل الطلبات الآن ✅' : 'تم إيقاف الطلبات مؤقتاً', 'success'); loadLive();
}

// ======================= التحليلات =======================
async function loadAnalytics() {
  const [from, to] = range();
  const { data: r, error } = await sb.rpc('analytics_report', { p_from: from, p_to: to });
  if (error) return toast(errMsg(error), 'error');
  const k = r.kpi, p = r.prev, per = r.days === 1 ? 'عن اليوم السابق' : r.days === 2 ? 'عن اليومين السابقين' : r.days <= 10 ? `عن الـ${r.days} أيام السابقة` : `عن الـ${r.days} يوماً السابقة`;
  document.getElementById('printTitle').textContent = `${settings.cafe_name} — تقرير من ${from} إلى ${to}`;
  const cancelRate = k.all_orders ? Math.round(k.cancelled / k.all_orders * 100) : 0;
  document.getElementById('kpis').innerHTML =
    tile('إجمالي المبيعات', omr(k.sales), delta(k.sales, p.sales, per), 'hero') +
    tile('الطلبات المدفوعة', k.orders, delta(k.orders, p.orders, per)) +
    tile('متوسط الفاتورة', omr(k.avg), delta(k.avg, p.avg, per)) +
    tile('القطع المباعة', k.items, delta(k.items, p.items, per)) +
    tile('الإلغاءات', `${k.cancelled} <small>(${cancelRate}%)</small>`, delta(k.cancelled, p.cancelled, per, true) + `<div class="sub">قيمتها ${omr(k.cancelled_amount)}</div>`) +
    tile('غير مدفوع', omr(k.unpaid), `<div class="sub">${k.unpaid_orders} طلب</div>`) +
    (Number(k.vat) > 0 ? tile('الضريبة المحصّلة', omr(k.vat)) : '');

  // المبيعات اليومية
  const days = []; for (let d = from; d <= to && days.length < 92; d = addDays(d, 1)) days.push(d);
  const dm = Object.fromEntries(r.by_day.map(x => [x.day, x]));
  document.getElementById('chartCard').classList.toggle('hidden', days.length < 2);
  bars(document.getElementById('chart'), document.getElementById('xlabels'), days.map(d => ({
    x: d.slice(5), v: Number(dm[d]?.amount || 0),
    tip: `${DAYS[new Date(d + 'T12:00:00Z').getUTCDay()]} ${d}: ${omr(dm[d]?.amount || 0)} — ${dm[d]?.count || 0} طلب` })), Math.ceil(days.length / 10));

  // ساعات الذروة
  const hm = Object.fromEntries(r.by_hour.map(x => [x.h, x]));
  bars(document.getElementById('hourChart'), document.getElementById('hourX'), [...Array(24).keys()].map(h => ({
    x: hourLabel(h), v: hm[h]?.count || 0, tip: `${hourLabel(h)}: ${hm[h]?.count || 0} طلب — ${omr(hm[h]?.amount || 0)}` })), 3);

  // خريطة الأيام × الساعات
  const cell = {}; let hmax = 0;
  r.heat.forEach(x => { cell[x.dow + '-' + x.h] = x.count; hmax = Math.max(hmax, x.count); });
  const step = v => !v ? 0 : Math.min(5, 1 + Math.floor((v / hmax) * 4.999));
  let html = '<div></div>' + [...Array(24).keys()].map(h => `<div class="hl">${h % 3 === 0 ? hourLabel(h) : ''}</div>`).join('');
  for (const d of [0, 1, 2, 3, 4, 5, 6]) {
    html += `<div class="lab">${DAYS[d]}</div>` + [...Array(24).keys()].map(h => {
      const v = cell[d + '-' + h] || 0;
      return `<div class="c" style="background:${HEAT[step(v)]}" title="${DAYS[d]} ${hourLabel(h)}: ${v} طلب"></div>`;
    }).join('');
  }
  document.getElementById('heat').innerHTML = html;
  document.getElementById('heatLegend').innerHTML = 'أقل ' + HEAT.map(c => `<i style="background:${c}"></i>`).join('') + ' أكثر <span style="margin-inline-start:8px">(مرّر على أي مربع لعدد الطلبات)</span>';

  hbars(document.getElementById('byCat'), r.by_category.map(x => ({ label: x.name, v: x.amount, extra: x.qty + ' قطعة' })));
  const sales = Number(k.sales) || 1, pct = v => Math.round(Number(v) / sales * 100) + '%';
  hbars(document.getElementById('byType'), Object.entries(r.by_type).map(([t, x]) => ({ label: TYPE_LABELS[t], v: x.amount, extra: `${x.count} طلب · ${pct(x.amount)}` })));
  hbars(document.getElementById('byPay'), Object.entries(r.by_payment).map(([t, x]) => ({ label: PAY_LABELS[t] || t, v: x.amount, extra: pct(x.amount) })));
  hbars(document.getElementById('topQty'), r.top_items.map(x => ({ label: x.name, v: x.qty, extra: omr(x.amount) })), v => v + ' ×');
  hbars(document.getElementById('topRev'), r.top_revenue.map(x => ({ label: x.name, v: x.amount, extra: x.qty + ' ×' })));

  const t = r.timing;
  document.getElementById('timing').innerHTML =
    tile('متوسط حتى الجاهزية', t.to_ready_avg != null ? t.to_ready_avg + ' د' : '—') +
    tile('متوسط حتى التسليم', t.to_deliver_avg != null ? t.to_deliver_avg + ' د' : '—') +
    tile('أبطأ طلب', t.to_ready_max != null ? t.to_ready_max + ' د' : '—') +
    tile('تأخر +15 د', t.measured ? Math.round(t.late / t.measured * 100) + '%' : '—', `<div class="sub">${t.late} من ${t.measured} طلب</div>`);
  hbars(document.getElementById('cancelReasons'), r.cancel_reasons.map(x => ({ label: x.reason, v: x.count })), v => v + ' طلب', 'لا توجد إلغاءات 👏');

  document.getElementById('staffPerf').innerHTML = '<tr><th>الموظف</th><th>طلبات</th><th>المبلغ</th><th>نقداً</th><th>بطاقة</th><th>تحويل</th></tr>' +
    (r.staff.map(s => `<tr><td>${esc(s.name)}</td><td class="num">${s.count}</td><td class="num"><b>${omr(s.amount)}</b></td>
      <td class="num">${omr(s.cash)}</td><td class="num">${omr(s.card)}</td><td class="num">${omr(s.transfer)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">لا يوجد</td></tr>');

  const c = r.customers;
  document.getElementById('custKpis').innerHTML = tile('زبائن بأرقام هواتف', c.with_phone) +
    tile('زبائن عائدون', c.returning, `<div class="sub">${c.with_phone ? Math.round(c.returning / c.with_phone * 100) : 0}% طلبوا أكثر من مرة</div>`);
  document.getElementById('topCust').innerHTML = '<tr><th>الزبون</th><th>الهاتف</th><th>طلبات</th><th>المبلغ</th></tr>' +
    (c.top.map(x => `<tr><td>${esc(x.name || '—')}</td><td class="num"><a href="https://wa.me/968${esc(String(x.phone).replace(/\D/g, '').replace(/^968/, ''))}" target="_blank" rel="noopener">${esc(x.phone)}</a></td>
      <td class="num">${x.count}</td><td class="num">${omr(x.amount)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">لا يوجد زبائن بأرقام هواتف في هذه الفترة</td></tr>');
  document.getElementById('slow').innerHTML = r.slow_items.length ? r.slow_items.map(n => `<span>${esc(n)}</span>`).join('') : '<span>كل الأصناف بيعت 👏</span>';

  // ملخص تلقائي بالكلمات
  const ins = [];
  if (Number(p.sales) > 0) { const g = Math.round((k.sales - p.sales) / p.sales * 100); ins.push(g >= 0 ? `📈 المبيعات ارتفعت <b>${g}%</b> ${per}.` : `📉 المبيعات انخفضت <b>${-g}%</b> ${per}.`); }
  const bestDay = [...r.by_day].sort((a, b) => b.amount - a.amount)[0];
  if (bestDay && days.length > 1) ins.push(`🏅 أفضل يوم: <b>${DAYS[new Date(bestDay.day + 'T12:00:00Z').getUTCDay()]} ${bestDay.day}</b> بمبيعات ${omr(bestDay.amount)}.`);
  const peak = [...r.by_hour].sort((a, b) => b.count - a.count)[0];
  if (peak) ins.push(`⏰ ساعة الذروة: <b>${hourLabel(peak.h)}</b> (${peak.count} طلب) — تأكد من جاهزية الطاقم في هذا الوقت.`);
  if (r.by_category[0]) ins.push(`☕ القسم الأقوى: <b>${esc(r.by_category[0].name)}</b> بنسبة ${pct(r.by_category[0].amount)} من المبيعات.`);
  if (r.top_items[0]) ins.push(`🏆 الصنف الأكثر طلباً: <b>${esc(r.top_items[0].name)}</b> (${r.top_items[0].qty} مرة).`);
  if (cancelRate >= 5) ins.push(`✖ نسبة الإلغاء ${cancelRate}% — أكثر سبب: <b>${esc(r.cancel_reasons[0]?.reason || '')}</b>.`);
  if (r.slow_items.length) ins.push(`🐢 ${r.slow_items.length} صنف لم يُبع في هذه الفترة.`);
  if (Number(k.unpaid) > 0) ins.push(`💸 مبالغ غير محصّلة: <b>${omr(k.unpaid)}</b> في ${k.unpaid_orders} طلب.`);
  document.getElementById('insights').innerHTML = (ins.length ? ins : ['لا توجد مبيعات في هذه الفترة بعد.']).map(x => `<li>${x}</li>`).join('');
}

// ======================= سجل النشاط =======================
const LOG_ICONS = { payment: '💵', cancel: '✖', delete: '🗑', refund: '⚠', price: '🏷', stock: '📦', menu: '🍽', settings: '⚙', staff: '👥' };
async function loadActivity() {
  const [from, to] = range();
  const start = new Date(from + 'T00:00:00+04:00').toISOString(), end = new Date(addDays(to, 1) + 'T00:00:00+04:00').toISOString();
  let q = sb.from('activity_log').select('*').gte('created_at', start).lt('created_at', end).order('created_at', { ascending: false }).limit(500);
  if (logKind) q = q.in('kind', logKind.split(','));
  const { data, error } = await q;
  if (error) return toast(errMsg(error), 'error');
  document.getElementById('logCount').textContent = data.length + ' حدث';
  document.getElementById('logList').innerHTML = data.map(x => `<div class="log-item ${x.severity}"><span class="ic">${LOG_ICONS[x.kind] || '•'}</span>
    <div style="flex:1"><div class="msg">${esc(x.message)}</div><div class="small muted">${esc(x.actor_name || '')} · ${fmtDateTime(x.created_at)}</div></div></div>`).join('')
    || '<div class="empty">لا توجد أحداث في هذه الفترة</div>';
}

// ======================= سجل الطلبات =======================
async function loadOrders() {
  const [from, to] = range();
  let q = sb.from('orders').select('*, order_items(item_name, qty, line_total, notes, id)')
    .gte('business_date', from).lte('business_date', to).order('created_at', { ascending: false }).limit(2000);
  const st = document.getElementById('fStatus').value, pay = document.getElementById('fPay').value;
  if (st) q = q.eq('status', st);
  if (pay) q = q.eq('payment_status', pay);
  const { data, error } = await q;
  if (error) return toast(errMsg(error), 'error');
  lastOrders = data;
  document.getElementById('ordersCount').textContent = data.length + ' طلب — ' + omr(data.filter(o => o.status !== 'cancelled').reduce((s, o) => s + Number(o.total), 0));
  document.getElementById('orderRows').innerHTML = data.map(o => `<tr>
    <td class="small">${fmtDateTime(o.created_at)}</td><td><b>${o.order_no}</b></td>
    <td>${TYPE_LABELS[o.order_type]} ${o.table_label ? esc(o.table_label) : o.car_plate ? esc(o.car_plate) : ''}</td>
    <td class="small">${o.order_items.map(i => i.qty + '× ' + esc(i.item_name)).join('، ')}</td>
    <td class="num">${omr(o.total)}</td><td><span class="badge ${o.status}">${STATUS_LABELS[o.status]}</span></td>
    <td><span class="badge ${o.payment_status}">${o.payment_status === 'paid' ? PAY_LABELS[o.payment_method] : 'غير مدفوع'}</span></td>
    <td class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn sm" onclick="printOrder('${o.id}')">🖨</button>
      ${isAdmin() ? `<button class="btn sm danger" onclick="deleteOrder('${o.id}')">حذف</button>` : ''}</td></tr>`).join('')
    || '<tr><td colspan="8" class="empty">لا توجد طلبات في هذه الفترة</td></tr>';
}

function printOrder(id) {
  const o = lastOrders.find(x => x.id === id);
  printReceipt(o, [...o.order_items].sort((a, b) => a.id - b.id), settings);
}

async function deleteOrder(id) {
  const o = lastOrders.find(x => x.id === id);
  if (!confirm(`حذف الطلب #${o.order_no} نهائياً؟ سيُحذف من التقارير. (يُفضّل الإلغاء بدل الحذف)`)) return;
  const { error } = await sb.from('orders').delete().eq('id', id);
  if (error) return toast(errMsg(error), 'error');
  toast('تم الحذف', 'success'); loadOrders();
}

function exportOrders() {
  const [from, to] = range();
  const rows = [['التاريخ', 'الوقت', 'رقم الطلب', 'النوع', 'طاولة/سيارة', 'الزبون', 'الهاتف', 'الأصناف', 'المجموع', 'الضريبة', 'الإجمالي (ر.ع.)', 'الحالة', 'الدفع', 'طريقة الدفع']];
  for (const o of lastOrders) rows.push([o.business_date, fmtTime(o.created_at), o.order_no, TYPE_LABELS[o.order_type],
    o.table_label || [o.car_plate, o.car_color].filter(Boolean).join(' '), o.customer_name, o.customer_phone,
    o.order_items.map(i => i.qty + 'x ' + i.item_name).join(' | '), o.subtotal, o.vat_amount, o.total,
    STATUS_LABELS[o.status], o.payment_status === 'paid' ? 'مدفوع' : 'غير مدفوع', PAY_LABELS[o.payment_method] || '']);
  downloadCSV(`orders_${from}_${to}.csv`, rows);
}

// ======================= المنيو =======================
async function loadMenu() {
  const [c, i] = await Promise.all([sb.from('categories').select('*').order('sort_order'), sb.from('menu_items').select('*').order('sort_order')]);
  if (c.error || i.error) return toast(errMsg(c.error || i.error), 'error');
  cats = c.data; items = i.data;
  document.getElementById('catTable').innerHTML = '<tr><th>القسم</th><th>الترتيب</th><th>الأصناف</th><th></th></tr>' +
    cats.map(c => `<tr><td>${esc(c.name)} ${c.active ? '' : '<span class="badge cancelled">مخفي</span>'}</td><td>${c.sort_order}</td>
      <td>${items.filter(i => i.category_id === c.id).length}</td>
      <td><button class="btn sm" onclick="editCategory(${c.id})">تعديل</button></td></tr>`).join('');
  const sel = document.getElementById('itemCatFilter'), cur = sel.value;
  sel.innerHTML = '<option value="">كل الأقسام</option>' + cats.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  sel.value = cur; renderItems();
}

let catFilter = '';
function setCatFilter(v) { catFilter = v; renderItems(); }

// قائمة الأصناف: سعر يُعدَّل مكانه، صورة بلمسة، ومفتاح متوفر/نفد — كل تغيير يُحفظ فوراً
function renderItems() {
  const q = (document.getElementById('itemSearch')?.value || '').trim().toLowerCase();
  document.getElementById('itemCatChips').innerHTML = [['', 'الكل'], ...cats.map(c => [String(c.id), c.name])]
    .map(([v, l]) => `<button class="${catFilter === v ? 'active' : ''}" onclick="setCatFilter('${v}')">${esc(l)}</button>`).join('')
    + '<button class="add-cat" onclick="editCategory()">＋ قسم</button>';
  const list = items.filter(i => (!catFilter || String(i.category_id) === catFilter) &&
    (!q || i.name.toLowerCase().includes(q) || (i.name_en || '').toLowerCase().includes(q)));
  const groups = [...cats, { id: null, name: 'بدون قسم' }].map(c => [c, list.filter(i => (i.category_id ?? null) === c.id)]).filter(([, a]) => a.length);
  document.getElementById('itemTable').innerHTML = groups.map(([c, arr]) => `<h3 class="cat-h">${esc(c.name)}</h3><div class="mi-list">${arr.map(itemRow).join('')}</div>`).join('')
    || `<div class="empty">${q ? 'لا يوجد صنف بهذا الاسم' : catFilter ? 'هذا القسم فارغ — اضغط «＋ صنف جديد» لإضافة أصنافه' : 'لا توجد أصناف بعد — اضغط «＋ صنف جديد»'}</div>`;
}

function itemRow(i) {
  return `<div class="mi ${i.available ? '' : 'out'}" id="mi-${i.id}">
    <button class="mi-photo" onclick="pickPhoto(${i.id})" aria-label="صورة ${esc(i.name)}">${i.image_url ? `<img src="${esc(i.image_url)}" alt="" loading="lazy">` : '📷'}<span class="cam">📷</span></button>
    <div class="mi-info">
      <div class="mi-name">${esc(i.name)} ${i.active ? '' : '<span class="badge cancelled">مخفي من المنيو</span>'}</div>
      ${hasSizes(i) ? `<button class="sizes-in" onclick="editItem(${i.id})" aria-label="أسعار أحجام ${esc(i.name)}">${i.sizes.map(z => `${esc(z.name)} <b class="num">${Number(z.price).toFixed(3)}</b>`).join(' · ')}</button>`
      : `<input class="price-in num" inputmode="decimal" value="${Number(i.price).toFixed(3)}" aria-label="سعر ${esc(i.name)}"
        onfocus="this.select()" onkeydown="if(event.key==='Enter')this.blur()" onchange="quickPrice(${i.id}, this)"> <span class="small">ر.ع.</span>`}
    </div>
    <div class="mi-side">
      <label class="switch" title="متوفر / نفد"><input type="checkbox" ${i.available ? 'checked' : ''} onchange="quickAvail(${i.id}, this.checked)"><span></span></label>
      <span class="avail">${i.available ? 'متوفر' : 'نفد'}</span>
    </div>
    <button class="btn sm mi-edit" onclick="editItem(${i.id})" aria-label="تعديل ${esc(i.name)}">✏️</button>
  </div>`;
}

async function quickPrice(id, el) {
  const it = items.find(i => i.id === id);
  const v = Number(String(el.value).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('٫', '.').replace(',', '.'));
  if (!(v >= 0) || el.value.trim() === '') { el.value = Number(it.price).toFixed(3); return toast('اكتب السعر بالأرقام، مثل 1.500', 'error'); }
  if (v === Number(it.price)) { el.value = v.toFixed(3); return; }
  const { error } = await sb.from('menu_items').update({ price: v }).eq('id', id);
  if (error) { el.value = Number(it.price).toFixed(3); return toast(errMsg(error), 'error'); }
  it.price = v; el.value = v.toFixed(3);
  el.classList.add('saved'); setTimeout(() => el.classList.remove('saved'), 1500);
  toast(`تم حفظ سعر «${it.name}»: ${omr(v)} ✅`, 'success');
}

async function quickAvail(id, v) {
  const { error } = await sb.from('menu_items').update({ available: v }).eq('id', id);
  if (error) { toast(errMsg(error), 'error'); return renderItems(); }
  const it = items.find(i => i.id === id); it.available = v;
  const row = document.getElementById('mi-' + id);
  if (row) { row.classList.toggle('out', !v); row.querySelector('.avail').textContent = v ? 'متوفر' : 'نفد'; }
  toast(v ? `«${it.name}» متوفر الآن ✅` : `«${it.name}» نفد — لن يستطيع الزبائن طلبه`, 'success');
}

let photoFor = null;
function pickPhoto(id) { photoFor = id; document.getElementById('quickFile').click(); }
async function quickPhoto(input) {
  const file = input.files && input.files[0]; input.value = '';
  const id = photoFor; if (!file || !id) return;
  const it = items.find(i => i.id === id), btn = document.querySelector(`#mi-${id} .mi-photo`);
  btn?.classList.add('busy');
  try {
    const url = await uploadImage(file);
    const { error } = await sb.from('menu_items').update({ image_url: url }).eq('id', id);
    if (error) throw error;
    if (it.image_url) removeStoredImage(it.image_url);
    it.image_url = url; renderItems();
    toast(`تم تحديث صورة «${it.name}» ✅`, 'success');
  } catch (e) { btn?.classList.remove('busy'); toast(errMsg(e), 'error'); }
}

function openModal(html) { document.getElementById('modalBody').innerHTML = html; document.getElementById('modal').classList.remove('hidden'); }
function closeModal() { document.getElementById('modal').classList.add('hidden'); }

function editCategory(id) {
  const c = cats.find(x => x.id === id) || { name: '', sort_order: Math.max(0, ...cats.map(x => x.sort_order)) + 1, active: true };
  openModal(`<h2>${id ? 'تعديل قسم' : 'قسم جديد'}</h2>
    <label>الاسم</label><input id="cName" value="${esc(c.name)}">
    <label>الترتيب</label><input id="cSort" type="number" value="${c.sort_order}">
    <label class="check" style="margin-top:12px"><input type="checkbox" id="cActive" ${c.active ? 'checked' : ''}> ظاهر في المنيو</label>
    <div class="row" style="margin-top:16px"><button class="btn primary" onclick="saveCategory(${id || 0})">حفظ</button>
    <button class="btn" onclick="closeModal()">إلغاء</button><span class="spacer"></span>
    ${id ? `<button class="btn danger" onclick="deleteCategory(${id})">حذف</button>` : ''}</div>`);
}

async function saveCategory(id) {
  const row = { name: document.getElementById('cName').value.trim(), sort_order: +document.getElementById('cSort').value || 0, active: document.getElementById('cActive').checked };
  if (!row.name) return toast('أدخل اسم القسم', 'error');
  if (cats.some(c => c.id !== id && c.name.trim() === row.name)) return toast('يوجد قسم بهذا الاسم', 'error');
  const { data, error } = id ? await sb.from('categories').update(row).eq('id', id).select('id').single()
    : await sb.from('categories').insert(row).select('id').single();
  if (error) return toast(errMsg(error), 'error');
  closeModal();
  if (!id) { catFilter = String(data.id); toast(`تمت إضافة قسم «${row.name}» ✅ أضف أصنافه الآن بزر «＋ صنف جديد»`, 'success'); }
  else toast('تم الحفظ', 'success');
  loadMenu();
}

async function deleteCategory(id) {
  if (!confirm('حذف القسم؟ أصنافه ستبقى في «بدون قسم».')) return;
  const { error } = await sb.from('categories').delete().eq('id', id);
  if (error) return toast(errMsg(error), 'error');
  if (catFilter === String(id)) catFilter = '';
  closeModal(); loadMenu();
}

function editItem(id) {
  const i = items.find(x => x.id === id) || { name: '', description: '', price: '', image_url: '', category_id: +catFilter || cats[0]?.id, sort_order: 0, available: true, active: true };
  openModal(`<h2>${id ? 'تعديل صنف' : 'صنف جديد'}</h2>
    <div class="row"><div style="flex:1;min-width:160px"><label>الاسم</label><input id="iName" value="${esc(i.name)}"></div>
      <div style="flex:1;min-width:160px"><label>الاسم بالإنجليزية (لشاشة الكاشير)</label><input id="iNameEn" dir="ltr" value="${esc(i.name_en || '')}" placeholder="e.g. Iced Latte"></div></div>
    <label>القسم</label><select id="iCat"><option value="">بدون قسم</option>${cats.map(c => `<option value="${c.id}" ${c.id === i.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <label class="check" style="margin-top:12px"><input type="checkbox" id="iHasSizes" ${hasSizes(i) ? 'checked' : ''} onchange="toggleSizes(this.checked)"> له أحجام (مثل صغير / كبير) ولكل حجم سعر</label>
    <div id="iSizesBox" class="${hasSizes(i) ? '' : 'hidden'}" style="border:1px solid var(--line);border-radius:12px;padding:10px;margin-top:6px">
      <div id="iSizes"></div>
      <button type="button" class="btn sm" onclick="addSizeRow()">＋ حجم آخر</button>
    </div>
    <div class="row"><div style="flex:1" id="iPriceWrap" class="${hasSizes(i) ? 'hidden' : ''}"><label>السعر (ر.ع.)</label><input id="iPrice" type="number" step="0.001" min="0" value="${i.price}" dir="ltr" placeholder="1.500"></div>
      <div style="flex:1"><label>الترتيب</label><input id="iSort" type="number" value="${i.sort_order}"></div></div>
    <label>الوصف</label><input id="iDesc" value="${esc(i.description || '')}">
    <label>صورة الصنف</label>
    <div class="row" style="align-items:center;gap:12px">
      <div id="iImgPrev" style="width:96px;height:96px;border-radius:14px;overflow:hidden;background:var(--brand-soft);display:grid;place-items:center;flex:none">${imgPrevHTML(i.image_url)}</div>
      <div style="flex:1;min-width:160px">
        <input type="file" id="iFile" accept="image/*" class="hidden" onchange="uploadItemImage(this)">
        <button type="button" class="btn sm primary" onclick="document.getElementById('iFile').click()">📷 رفع صورة</button>
        <button type="button" class="btn sm" onclick="setItemImage('')">إزالة</button>
        <div class="small muted" id="iImgState" style="margin-top:6px">من الكاميرا أو المعرض — تُقصّ مربعة وتُضغط تلقائياً</div>
      </div>
    </div>
    <details style="margin-top:6px"><summary class="small muted" style="cursor:pointer">أو ضع رابط صورة</summary>
      <input id="iImg" dir="ltr" value="${esc(i.image_url || '')}" placeholder="https://..." oninput="document.getElementById('iImgPrev').innerHTML = imgPrevHTML(this.value)"></details>
    <label class="check" style="margin-top:12px"><input type="checkbox" id="iAvail" ${i.available ? 'checked' : ''}> متوفر الآن</label>
    <label class="check"><input type="checkbox" id="iActive" ${i.active ? 'checked' : ''}> ظاهر في المنيو</label>
    <div class="row" style="margin-top:16px"><button class="btn primary" onclick="saveItem(${id || 0})">حفظ</button>
    <button class="btn" onclick="closeModal()">إلغاء</button><span class="spacer"></span>
    ${id ? `<button class="btn danger" onclick="deleteItem(${id})">حذف</button>` : ''}</div>`);
  editSizes = hasSizes(i) ? i.sizes.map(z => ({ ...z })) : [{ name: 'صغير', name_en: 'Small', price: '' }, { name: 'كبير', name_en: 'Large', price: '' }];
  renderSizeRows();
}

// ---------- أحجام الصنف ----------
const hasSizes = i => Array.isArray(i?.sizes) && i.sizes.length > 0;
let editSizes = [];
function toggleSizes(on) {
  document.getElementById('iSizesBox').classList.toggle('hidden', !on);
  document.getElementById('iPriceWrap').classList.toggle('hidden', on);
}
function readSizeRows() {
  document.querySelectorAll('#iSizes .size-row').forEach((r, k) => {
    editSizes[k] = { name: r.querySelector('.zN').value.trim(), name_en: r.querySelector('.zE').value.trim(), price: r.querySelector('.zP').value.trim() };
  });
}
function renderSizeRows() {
  document.getElementById('iSizes').innerHTML = editSizes.map((z, k) => `<div class="row size-row" style="align-items:flex-end;margin-bottom:8px">
    <div style="flex:1;min-width:90px"><label>الحجم ${k + 1}</label><input class="zN" value="${esc(z.name)}" placeholder="صغير"></div>
    <div style="flex:1;min-width:90px"><label>بالإنجليزية</label><input class="zE" dir="ltr" value="${esc(z.name_en || '')}" placeholder="Small"></div>
    <div style="flex:1;min-width:90px"><label>السعر (ر.ع.)</label><input class="zP" type="number" step="0.001" min="0" dir="ltr" value="${z.price}" placeholder="1.000"></div>
    ${editSizes.length > 2 ? `<button type="button" class="btn sm danger" onclick="removeSizeRow(${k})" aria-label="حذف الحجم">✕</button>` : ''}</div>`).join('');
}
function addSizeRow() { readSizeRows(); if (editSizes.length >= 4) return toast('أقصى عدد 4 أحجام', 'error'); editSizes.push({ name: '', name_en: '', price: '' }); renderSizeRows(); }
function removeSizeRow(k) { readSizeRows(); editSizes.splice(k, 1); renderSizeRows(); }

// ---------- صور الأصناف (Supabase Storage) ----------
const IMG_BUCKET = 'menu-images';
function imgPrevHTML(url) {
  return url ? `<img src="${esc(url)}" alt="" style="width:100%;height:100%;object-fit:cover">` : '<span style="font-size:2rem">📷</span>';
}
function setItemImage(url) {
  document.getElementById('iImg').value = url;
  document.getElementById('iImgPrev').innerHTML = imgPrevHTML(url);
}
function storagePath(url) {
  const m = String(url || '').match(new RegExp('/storage/v1/object/public/' + IMG_BUCKET + '/(.+)$'));
  return m ? decodeURIComponent(m[1]) : null;
}
// قصّ مربع من المنتصف + تصغير إلى 800px + JPEG مضغوط
async function squareJpeg(file, size = 800) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  const src = bmp || await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = URL.createObjectURL(file); });
  const w = src.width, h = src.height, s = Math.min(w, h), out = Math.min(size, s);
  const c = document.createElement('canvas'); c.width = c.height = out;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out, out);
  ctx.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, out, out);
  return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82));
}
async function uploadImage(file) {
  if (!file.type.startsWith('image/')) throw new Error('اختر ملف صورة');
  const blob = await squareJpeg(file);
  const path = `items/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await sb.storage.from(IMG_BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return sb.storage.from(IMG_BUCKET).getPublicUrl(path).data.publicUrl;
}
async function uploadItemImage(input) {
  const file = input.files && input.files[0]; input.value = '';
  if (!file) return;
  if (!file.type.startsWith('image/')) return toast('اختر ملف صورة', 'error');
  const st = document.getElementById('iImgState');
  st.textContent = '⏳ جارٍ تجهيز الصورة ورفعها…';
  try {
    setItemImage(await uploadImage(file));
    st.textContent = '✅ تم الرفع — اضغط «حفظ» لاعتمادها';
  } catch (e) {
    st.textContent = '❌ تعذّر الرفع'; toast(errMsg(e), 'error');
  }
}
async function removeStoredImage(url) {
  const p = storagePath(url);
  if (p) await sb.storage.from(IMG_BUCKET).remove([p]).catch(() => {});
}

async function saveItem(id) {
  const v = k => document.getElementById(k).value.trim();
  const row = { name: v('iName'), name_en: v('iNameEn') || null, category_id: +v('iCat') || null, price: Number(v('iPrice')), sort_order: +v('iSort') || 0,
    description: v('iDesc') || null, image_url: v('iImg') || null,
    available: document.getElementById('iAvail').checked, active: document.getElementById('iActive').checked };
  if (!row.name) return toast('أدخل اسم الصنف', 'error');
  if (document.getElementById('iHasSizes').checked) {
    readSizeRows();
    const zs = editSizes.map(z => ({ name: z.name, name_en: z.name_en || null, price: Number(String(z.price).replace(',', '.')) }));
    if (zs.length < 2) return toast('أضف حجمين على الأقل', 'error');
    if (zs.some(z => !z.name)) return toast('اكتب اسم كل حجم', 'error');
    if (zs.some((z, k) => editSizes[k].price === '' || !(z.price >= 0))) return toast('أدخل سعر كل حجم', 'error');
    row.sizes = zs; row.price = Math.min(...zs.map(z => z.price));
  } else {
    row.sizes = null;
    if (v('iPrice') === '' || !(row.price >= 0)) return toast('أدخل سعراً صحيحاً', 'error');
  }
  const old = id ? items.find(x => x.id === id)?.image_url : null;
  const { error } = id ? await sb.from('menu_items').update(row).eq('id', id) : await sb.from('menu_items').insert(row);
  if (error) return toast(errMsg(error), 'error');
  if (old && old !== row.image_url) removeStoredImage(old); // حذف الصورة القديمة من التخزين
  closeModal(); toast('تم الحفظ', 'success'); loadMenu();
}

async function deleteItem(id) {
  if (!confirm('حذف الصنف نهائياً؟ (الطلبات السابقة تبقى في التقارير). يمكنك بدلاً من ذلك إخفاؤه.')) return;
  const old = items.find(x => x.id === id)?.image_url;
  const { error } = await sb.from('menu_items').delete().eq('id', id);
  if (error) return toast(errMsg(error), 'error');
  if (old) removeStoredImage(old);
  closeModal(); loadMenu();
}

// ======================= الطاولات و QR =======================
function baseUrl() {
  const u = (settings.site_url || '').trim();
  return u ? u.replace(/\/+$/, '').replace(/\/menu\.html$/, '') + '/' : location.href.replace(/[^/]*([?#].*)?$/, '');
}

function qrSVG(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

async function loadTables() {
  const { data, error } = await sb.from('cafe_tables').select('*');
  if (error) return toast(errMsg(error), 'error');
  data.sort((a, b) => a.label.localeCompare(b.label, 'ar', { numeric: true }));
  const base = baseUrl();
  document.getElementById('baseUrl').textContent = base + 'menu.html';
  const card = (title, sub, url, extra = '') => `<div class="qr-card"><div class="coaster"></div><img class="qlogo" src="assets/img/logo.png" alt="">${qrSVG(url)}<div class="t">${title}</div>
    <div class="small muted">${sub}</div>${extra}</div>`;
  document.getElementById('qrGrid').innerHTML =
    card('☕ اطلب من غراوس', settings.takeaway_enabled ? 'رمز موحّد — طاولة أو سيارة أو سفري' : 'رمز موحّد — طاولة أو سيارة', base + 'menu.html') +
    card('🚗 اطلب من سيارتك', esc(settings.cafe_name), base + 'menu.html?type=car') +
    (settings.takeaway_enabled ? card('🥡 طلب سفري', esc(settings.cafe_name), base + 'menu.html?type=takeaway') : '') +
    data.map(t => card('🪑 طاولة ' + esc(t.label), 'امسح الرمز للطلب', base + 'menu.html?table=' + encodeURIComponent(t.label),
      `<div class="row no-print" style="justify-content:center;margin-top:8px">
        <a class="btn sm" target="_blank" href="${base}menu.html?table=${encodeURIComponent(t.label)}">فتح</a>
        <button class="btn sm danger" onclick="deleteTable(${t.id}, '${esc(t.label)}')">حذف</button></div>`)).join('');
}

async function addTables() {
  const a = +document.getElementById('tFrom').value, b = +document.getElementById('tTo').value || a;
  if (!a || b < a || b - a > 200) return toast('أدخل أرقاماً صحيحة', 'error');
  const rows = []; for (let n = a; n <= b; n++) rows.push({ label: String(n) });
  const { error } = await sb.from('cafe_tables').upsert(rows, { onConflict: 'label', ignoreDuplicates: true });
  if (error) return toast(errMsg(error), 'error');
  toast('تمت الإضافة', 'success'); loadTables();
}

async function deleteTable(id, label) {
  if (!confirm('حذف الطاولة ' + label + '؟')) return;
  const { error } = await sb.from('cafe_tables').delete().eq('id', id);
  if (error) return toast(errMsg(error), 'error');
  loadTables();
}

// ======================= الموظفون =======================
async function loadStaff() {
  const { data, error } = await sb.from('staff').select('*').order('created_at');
  if (error) return toast(errMsg(error), 'error');
  staffList = data;
  document.getElementById('staffTable').innerHTML = '<tr><th>الاسم</th><th>اسم المستخدم</th><th>الدور</th><th>الحالة</th><th></th></tr>' +
    data.map(s => `<tr><td>${esc(s.full_name)}</td>
      <td class="num" dir="ltr" style="text-align:inherit">${s.username ? '<b>' + esc(s.username) + '</b>' : `<span class="small muted">${esc(s.email || '')}</span>`}</td>
      <td><select style="width:auto" onchange="updateStaff('${s.user_id}', {role: this.value})" ${s.user_id === me.user_id ? 'disabled' : ''}>
        ${Object.entries(ROLE_LABELS).map(([k, v]) => `<option value="${k}" ${k === s.role ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
      <td>${s.user_id === me.user_id ? '<span class="badge paid">أنت</span>' :
        `<label class="check"><input type="checkbox" ${s.active ? 'checked' : ''} onchange="updateStaff('${s.user_id}', {active: this.checked})"> نشط</label>`}</td>
      <td>${s.user_id === me.user_id ? '' : `<button class="btn sm" onclick="resetStaffPass('${s.user_id}')">🔑 كلمة مرور جديدة</button>`}</td></tr>`).join('');
}

async function updateStaff(uid, patch) {
  const { error } = await sb.from('staff').update(patch).eq('user_id', uid);
  toast(error ? errMsg(error) : 'تم التحديث', error ? 'error' : 'success');
}

function randomPass() {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint32Array(8));
  return Array.from(r, x => a[x % a.length]).join('');
}
function genPass() { document.getElementById('sPass').value = randomPass(); }

// بطاقة بيانات الدخول لتسليمها للموظف
function showCredentials(name, username, pass) {
  const url = new URL('login.html', location.href).href;
  const text = `بيانات دخول ${name} — ${settings.cafe_name || 'غراوس'}\nالرابط: ${url}\nاسم المستخدم: ${username}\nكلمة المرور: ${pass}`;
  openModal(`<h2>✅ بيانات دخول الموظف</h2>
    <p class="muted small">انسخها وأرسلها للموظف، فلن تظهر كلمة المرور مرة أخرى.</p>
    <div class="card" style="background:var(--brand-soft);line-height:2">
      <div>👤 <b>${esc(name)}</b></div>
      <div>🔗 <span dir="ltr" class="small">${esc(url)}</span></div>
      <div>اسم المستخدم: <b dir="ltr">${esc(username)}</b></div>
      <div>كلمة المرور: <b dir="ltr">${esc(pass)}</b></div>
    </div>
    <div class="row" style="margin-top:14px">
      <button class="btn primary" id="credCopy">📋 نسخ</button>
      <a class="btn" target="_blank" href="https://wa.me/?text=${encodeURIComponent(text)}">واتساب</a>
      <span class="spacer"></span><button class="btn" onclick="closeModal()">تم</button></div>`);
  document.getElementById('credCopy').onclick = () => navigator.clipboard.writeText(text).then(() => toast('تم النسخ', 'success'), () => toast('انسخ البيانات يدوياً', 'error'));
}

async function addStaff() {
  const v = id => document.getElementById(id).value.trim();
  const name = v('sName'), username = v('sUser').toLowerCase(), pass = v('sPass'), role = v('sRole');
  if (!name) return toast('أدخل اسم الموظف', 'error');
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) return toast('اسم المستخدم: 3 أحرف إنجليزية أو أرقام على الأقل، بدون مسافات', 'error');
  if (pass.length < 6) return toast('كلمة المرور 6 أحرف على الأقل', 'error');
  const { error } = await sb.rpc('admin_create_staff', { p_username: username, p_password: pass, p_full_name: name, p_role: role });
  if (error) return toast(errMsg(error), 'error');
  ['sName', 'sUser', 'sPass'].forEach(id => document.getElementById(id).value = '');
  loadStaff(); showCredentials(name, username, pass);
}

let staffList = [];
async function resetStaffPass(uid) {
  const st = staffList.find(x => x.user_id === uid); if (!st) return;
  const name = st.full_name, username = st.username;
  const pass = prompt(`كلمة المرور الجديدة لـ ${name} (6 أحرف على الأقل):`, randomPass());
  if (pass === null) return;
  if (pass.trim().length < 6) return toast('كلمة المرور 6 أحرف على الأقل', 'error');
  const { error } = await sb.rpc('admin_set_staff_password', { p_user_id: uid, p_password: pass.trim() });
  if (error) return toast(errMsg(error), 'error');
  showCredentials(name, username || '—', pass.trim());
}

// ======================= الإعدادات =======================
async function loadSettingsForm() {
  settings = await loadSettings();
  const f = document.getElementById('settingsForm');
  for (const el of f.elements) if (el.name) el.type === 'checkbox' ? el.checked = !!settings[el.name] : el.value = settings[el.name] ?? '';
  f.onsubmit = async e => {
    e.preventDefault();
    const row = {};
    for (const el of f.elements) if (el.name) row[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value || 0) : (el.value.trim() || null);
    if (!row.cafe_name) return toast('أدخل اسم المقهى', 'error');
    const { error } = await sb.from('settings').update(row).eq('id', 1);
    if (error) return toast(errMsg(error), 'error');
    settings = { ...settings, ...row };
    document.getElementById('cafeName').textContent = settings.cafe_name + ' — الإدارة';
    toast('تم حفظ الإعدادات', 'success');
  };
}

init();
