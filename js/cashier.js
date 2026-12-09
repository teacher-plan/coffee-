// شاشة الكاشير: استقبال الطلبات لحظياً وإدارة حالتها والدفع — تدعم العربية والإنجليزية
let me, settings, orders = [], services = [], filter = 'all', known = null, audioCtx = null, reloadT = null;
let lang = localStorage.getItem('cashierLang') || 'ar', enNames = {};

// ---------- اللغة ----------
const T = {
  ar: {
    install: '📲 تثبيت التطبيق', newOrder: '＋ طلب جديد', stock: '📦 توفر الأصناف', admin: 'لوحة الإدارة', logout: 'خروج',
    fAll: 'الكل', fTables: '🪑 طاولات', fCars: '🚗 سيارات', fTakeaway: '🥡 سفري', connecting: '● جارٍ الاتصال…',
    live: '● متصل — التحديث لحظي', reconnecting: '● إعادة الاتصال…',
    colNew: '🆕 جديد', colPrep: '⏳ قيد التحضير', colReady: '✅ جاهز للتسليم', till: 'صندوق اليوم', doneToday: 'طلبات اليوم المنتهية',
    thType: 'النوع', thTime: 'الوقت', thTotal: 'الإجمالي', thStatus: 'الحالة', thPay: 'الدفع',
    stockTitle: 'توفر الأصناف', stockHint: 'الصنف غير المتوفر يظهر للزبائن "نفد" ولا يمكن طلبه.',
    none: 'لا يوجد', title: 'شاشة الكاشير', table: 'طاولة', takeaway: '🥡 سفري', min: 'د',
    bill: '🧾 طلب الحساب', waiter: '🙋 نداء',
    collected: 'إجمالي المحصّل', unpaidSum: 'غير مدفوع', ordersCount: 'عدد الطلبات',
    startPrep: '▶ بدء التحضير', markReady: '✓ جاهز', delivered: '📦 تم التسليم', print: '🖨 طباعة', cancel: 'إلغاء',
    paid: 'مدفوع', unpaid: 'غير مدفوع', cashBtn: '💵 نقداً', cardBtn: '💳 بطاقة', transferBtn: '📲 تحويل',
    confirmPay: (amt, m, n) => `تأكيد استلام ${amt} — ${m} للطلب #${n}؟`, payDone: 'تم تسجيل الدفع',
    cancelReason: 'سبب الإلغاء (يظهر للزبون):', cancelDefault: 'نفاد أحد الأصناف',
    alertsOn: '🔔 التنبيهات مفعّلة', tapSound: '🔔 اضغط لتفعيل الصوت', enableAlerts: '🔔 تفعيل التنبيهات',
    notifOkT: '✅ تم تفعيل الإشعارات', notifOkB: 'ستصلك رسالة على هذا الجهاز مع كل طلب سيارة جديد',
    alertsToast: 'تم تفعيل الصوت والإشعارات ✅', deniedToast: 'الإشعارات محظورة من إعدادات المتصفح — فعّلها من إعدادات الموقع. الصوت يعمل.',
    noNotifToast: 'تم تفعيل الصوت ✅ (هذا المتصفح لا يدعم الإشعارات — ثبّت التطبيق لتفعيلها)',
    carNewT: n => `🚗 طلب سيارة جديد #${n}`, plate: 'لوحة', totalLbl: 'الإجمالي',
    nowAvail: 'أصبح متوفراً', nowOut: 'تم وضعه "نفد"',
    status: STATUS_LABELS, pay: PAY_LABELS, roles: ROLE_LABELS,
  },
  en: {
    install: '📲 Install app', newOrder: '＋ New order', stock: '📦 Item stock', admin: 'Admin panel', logout: 'Log out',
    fAll: 'All', fTables: '🪑 Tables', fCars: '🚗 Cars', fTakeaway: '🥡 Takeaway', connecting: '● Connecting…',
    live: '● Connected — live updates', reconnecting: '● Reconnecting…',
    colNew: '🆕 New', colPrep: '⏳ Preparing', colReady: '✅ Ready to serve', till: "Today's till", doneToday: "Today's completed orders",
    thType: 'Type', thTime: 'Time', thTotal: 'Total', thStatus: 'Status', thPay: 'Payment',
    stockTitle: 'Item stock', stockHint: 'Unavailable items show as "Sold out" to customers and cannot be ordered.',
    none: 'None', title: 'Cashier', table: 'Table', takeaway: '🥡 Takeaway', min: 'min',
    bill: '🧾 Bill request', waiter: '🙋 Waiter call',
    collected: 'Total collected', unpaidSum: 'Unpaid', ordersCount: 'Orders',
    startPrep: '▶ Start preparing', markReady: '✓ Ready', delivered: '📦 Delivered', print: '🖨 Print', cancel: 'Cancel',
    paid: 'Paid', unpaid: 'Unpaid', cashBtn: '💵 Cash', cardBtn: '💳 Card', transferBtn: '📲 Transfer',
    confirmPay: (amt, m, n) => `Confirm receiving ${amt} — ${m} for order #${n}?`, payDone: 'Payment recorded',
    cancelReason: 'Cancellation reason (shown to the customer):', cancelDefault: 'نفاد أحد الأصناف (Item sold out)',
    alertsOn: '🔔 Alerts on', tapSound: '🔔 Tap to enable sound', enableAlerts: '🔔 Enable alerts',
    notifOkT: '✅ Notifications enabled', notifOkB: 'You will be notified on this device for every new car order',
    alertsToast: 'Sound and notifications enabled ✅', deniedToast: 'Notifications are blocked in browser settings — allow them for this site. Sound works.',
    noNotifToast: 'Sound enabled ✅ (this browser has no notifications — install the app to enable them)',
    carNewT: n => `🚗 New car order #${n}`, plate: 'Plate', totalLbl: 'Total',
    nowAvail: 'Now available', nowOut: 'Marked as sold out',
    status: { new: 'New', preparing: 'Preparing', ready: 'Ready', delivered: 'Delivered', cancelled: 'Cancelled' },
    pay: { cash: 'Cash', card: 'Card', transfer: 'Transfer' },
    roles: { admin: 'Manager', accountant: 'Accountant', cashier: 'Cashier' },
  },
};
const t = k => T[lang][k] ?? T.ar[k] ?? k;
const money = n => lang === 'en' ? Number(n || 0).toFixed(3) + ' OMR' : omr(n);
const timeOf = ts => new Date(ts).toLocaleTimeString(lang === 'en' ? 'en-GB' : 'ar-OM', { timeZone: 'Asia/Muscat', hour: '2-digit', minute: '2-digit' });
const itemName = i => (lang === 'en' && enNames[i.item_id]) || i.item_name;

function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
  document.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.dataset.i18n));
  document.getElementById('langBtn').textContent = lang === 'en' ? 'عربي' : 'EN';
  if (me) document.getElementById('who').textContent = me.full_name + ' (' + t('roles')[me.role] + ')';
  updateAlertBtn();
}
function toggleLang() {
  lang = lang === 'en' ? 'ar' : 'en';
  localStorage.setItem('cashierLang', lang);
  applyLang(); render();
}

async function init() {
  applyLang();
  me = await requireRole(['admin', 'cashier']);
  settings = await loadSettings();
  document.getElementById('cafeName').textContent = settings.cafe_name;
  if (me.role === 'admin') document.getElementById('adminLink').classList.remove('hidden');
  document.getElementById('fTakeaway').classList.toggle('hidden', !settings.takeaway_enabled);
  const { data: names } = await sb.from('menu_items').select('id,name_en');
  (names || []).forEach(r => { if (r.name_en) enNames[r.id] = r.name_en; });
  applyLang();
  document.querySelectorAll('#filterTabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('#filterTabs button').forEach(x => x.classList.remove('active'));
    b.classList.add('active'); filter = b.dataset.f; render();
  });
  await reload();
  sb.channel('cashier')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, scheduleReload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, scheduleReload)
    .subscribe(st => {
      const el = document.getElementById('liveState');
      el.dataset.i18n = st === 'SUBSCRIBED' ? 'live' : 'reconnecting';
      el.textContent = t(el.dataset.i18n);
      el.style.color = st === 'SUBSCRIBED' ? 'var(--ok)' : 'var(--warn)';
    });
  updateAlertBtn();
  setInterval(reload, 30000);       // احتياط في حال انقطع الاتصال اللحظي
  setInterval(render, 60000);       // تحديث عدّاد الدقائق
}

function scheduleReload() { clearTimeout(reloadT); reloadT = setTimeout(reload, 400); }

async function reload() {
  const today = muscatDate();
  const [o, s] = await Promise.all([
    sb.from('orders').select('*, order_items(*)')
      .or(`business_date.eq.${today},status.in.(new,preparing,ready)`).order('created_at'),
    sb.from('service_requests').select('*').eq('status', 'open').order('created_at'),
  ]);
  if (o.error) return toast(errMsg(o.error), 'error');
  orders = o.data; services = s.data || [];
  const newIds = orders.filter(x => x.status === 'new').map(x => x.id);
  const fresh = known ? newIds.filter(id => !known.has(id)) : [];
  const freshSvc = known ? services.filter(r => !known.has('s' + r.id)) : [];
  const freshCars = orders.filter(x => fresh.includes(x.id) && x.order_type === 'car');
  if (freshCars.length) { carHorn(); freshCars.forEach(notifyCar); }
  else if (fresh.length || freshSvc.length) beep();
  known = new Set([...orders.map(x => x.id), ...services.map(r => 's' + r.id)]);
  render(fresh);
}

function whereOf(o) {
  return o.order_type === 'dine_in' ? '🪑 ' + t('table') + ' ' + esc(o.table_label)
    : o.order_type === 'car' ? '🚗 ' + esc(o.car_plate) + (o.car_color ? ' — ' + esc(o.car_color) : '') : t('takeaway');
}

function render(fresh = []) {
  const list = orders.filter(o => filter === 'all' || o.order_type === filter);
  for (const st of ['new', 'preparing', 'ready']) {
    const arr = list.filter(o => o.status === st);
    document.getElementById('c-' + st).textContent = arr.length;
    document.getElementById('col-' + st).innerHTML = arr.map(o => cardHTML(o, fresh.includes(o.id))).join('') || `<div class="empty">${t('none')}</div>`;
  }
  const n = orders.filter(o => o.status === 'new').length;
  document.title = (n ? `(${n}) ` : '') + t('title');

  document.getElementById('svcBar').innerHTML = services.map(r =>
    `<button class="btn" onclick="doneService(${r.id})">${r.request_type === 'bill' ? t('bill') : t('waiter')} — ${t('table')} ${esc(r.table_label)} <small>(${minutesAgo(r.created_at)} ${t('min')}) ✓</small></button>`).join('');

  const today = muscatDate();
  const done = orders.filter(o => ['delivered', 'cancelled'].includes(o.status) && o.business_date === today).reverse();
  document.getElementById('doneRows').innerHTML = done.map(o => `<tr>
    <td><b>${o.order_no}</b></td><td>${whereOf(o)}</td><td>${timeOf(o.created_at)}</td><td class="num">${money(o.total)}</td>
    <td><span class="badge ${o.status}">${t('status')[o.status]}</span></td>
    <td>${o.status === 'cancelled' ? '—' : o.payment_status === 'paid' ? `<span class="badge paid">${t('pay')[o.payment_method]}</span>` : payButtons(o)}</td>
    <td><button class="btn sm" onclick="printOrder('${o.id}')">🖨</button></td></tr>`).join('') || `<tr><td colspan="7" class="empty">${t('none')}</td></tr>`;

  // ملخص الصندوق
  const todays = orders.filter(o => o.business_date === today && o.status !== 'cancelled');
  const paid = todays.filter(o => o.payment_status === 'paid');
  const sum = a => a.reduce((s, o) => s + Number(o.total), 0);
  document.getElementById('todayLabel').textContent = today;
  document.getElementById('cashStats').innerHTML = [
    [t('collected'), sum(paid)],
    [t('pay').cash, sum(paid.filter(o => o.payment_method === 'cash'))],
    [t('pay').card, sum(paid.filter(o => o.payment_method === 'card'))],
    [t('pay').transfer, sum(paid.filter(o => o.payment_method === 'transfer'))],
    [t('unpaidSum'), sum(todays.filter(o => o.payment_status === 'unpaid'))],
  ].map(([k, v]) => `<div class="stat"><div class="muted small">${k}</div><div class="v num">${money(v)}</div></div>`).join('') +
    `<div class="stat"><div class="muted small">${t('ordersCount')}</div><div class="v num">${todays.length}</div></div>`;
}

function payButtons(o) {
  return `<span class="row" style="gap:4px"><button class="btn sm ok" onclick="pay('${o.id}','cash')">${t('cashBtn')}</button>
    <button class="btn sm" onclick="pay('${o.id}','card')">${t('cardBtn')}</button><button class="btn sm" onclick="pay('${o.id}','transfer')">${t('transferBtn')}</button></span>`;
}

function cardHTML(o, isFresh) {
  const mins = minutesAgo(o.created_at);
  const next = { new: ['preparing', t('startPrep')], preparing: ['ready', t('markReady')], ready: ['delivered', t('delivered')] }[o.status];
  return `<div class="order ${o.status} ${isFresh ? 'flash' : ''}">
    <div class="head"><span class="no num">#${o.order_no}</span><span class="where">${whereOf(o)}</span><span class="spacer"></span>
      <span class="${mins >= 15 && o.status !== 'ready' ? 'late' : 'muted'} small">${timeOf(o.created_at)} · ${mins} ${t('min')}</span></div>
    ${o.customer_name || o.customer_phone ? `<div class="small muted">${esc(o.customer_name || '')} ${o.customer_phone ? '<span class="num">' + esc(o.customer_phone) + '</span>' : ''}</div>` : ''}
    <ul>${o.order_items.sort((a, b) => a.id - b.id).map(i => `<li><b>${i.qty}×</b> ${esc(itemName(i))}${i.notes ? ` <small>(${esc(i.notes)})</small>` : ''}</li>`).join('')}</ul>
    ${o.notes ? `<div class="note">📝 ${esc(o.notes)}</div>` : ''}
    <div class="row"><b class="num">${money(o.total)}</b><span class="badge ${o.payment_status}">${o.payment_status === 'paid' ? t('paid') + ' · ' + t('pay')[o.payment_method] : t('unpaid')}</span></div>
    <div class="acts">
      <button class="btn sm primary" onclick="setStatus('${o.id}','${next[0]}')">${next[1]}</button>
      ${o.payment_status === 'unpaid' ? payButtons(o) : ''}
      <button class="btn sm" onclick="printOrder('${o.id}')">${t('print')}</button>
      ${o.status === 'new' ? `<button class="btn sm danger" onclick="cancelOrder('${o.id}')">${t('cancel')}</button>` : ''}
    </div></div>`;
}

async function update(id, patch) {
  const { error } = await sb.from('orders').update(patch).eq('id', id);
  if (error) { toast(errMsg(error), 'error'); return false; }
  const o = orders.find(x => x.id === id); Object.assign(o, patch); render(); return true;
}

function setStatus(id, status) { return update(id, { status }); }

function pay(id, method) {
  const o = orders.find(x => x.id === id);
  if (!confirm(t('confirmPay')(money(o.total), t('pay')[method], o.order_no))) return;
  update(id, { payment_status: 'paid', payment_method: method }).then(ok => ok && toast(t('payDone'), 'success'));
}

function cancelOrder(id) {
  const reason = prompt(t('cancelReason'), t('cancelDefault'));
  if (reason === null) return;
  update(id, { status: 'cancelled', cancel_reason: reason || null });
}

function printOrder(id) {
  const o = orders.find(x => x.id === id);
  printReceipt(o, [...o.order_items].sort((a, b) => a.id - b.id), settings);
}

async function doneService(id) {
  const { error } = await sb.from('service_requests').update({ status: 'done' }).eq('id', id);
  if (error) return toast(errMsg(error), 'error');
  services = services.filter(r => r.id !== id); render();
}

// ---------- التنبيهات: صوت + إشعارات النظام لطلبات السيارات ----------
let wakeLock = null;
async function enableSound() {
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  audioCtx.resume();
  let perm = 'unsupported';
  if ('Notification' in window) {
    perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  }
  keepAwake();
  localStorage.setItem('cashierAlerts', '1');
  if (perm === 'granted') {
    showNote(t('notifOkT'), t('notifOkB'), 'test');
    toast(t('alertsToast'), 'success');
  } else if (perm === 'denied') {
    toast(t('deniedToast'), 'error');
  } else {
    toast(t('noNotifToast'));
  }
  beep();
  updateAlertBtn();
}
function updateAlertBtn() {
  const b = document.getElementById('soundBtn'); if (!b) return;
  const notif = 'Notification' in window && Notification.permission === 'granted';
  const sound = audioCtx && audioCtx.state === 'running';
  b.textContent = sound && notif ? t('alertsOn') : notif ? t('tapSound') : t('enableAlerts');
  b.classList.toggle('primary', !(sound && notif));
}
// منع إطفاء الشاشة أثناء العمل (إن كان الجهاز يدعم ذلك)
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => wakeLock = null); } } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && localStorage.getItem('cashierAlerts')) keepAwake(); });

async function showNote(title, body, tag, data = {}) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opts = { body, tag, renotify: true, requireInteraction: tag !== 'test', lang, dir: lang === 'en' ? 'ltr' : 'rtl',
    icon: 'assets/img/staff-192.png', badge: 'assets/img/staff-192.png', vibrate: [200, 100, 200, 100, 400],
    data: { url: 'cashier.html', ...data } };
  try {
    const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration();
    if (reg) return await reg.showNotification(title, opts);
  } catch (e) {}
  try { const n = new Notification(title, opts); n.onclick = () => { window.focus(); n.close(); }; } catch (e) {}
}
function notifyCar(o) {
  const items = [...(o.order_items || [])].sort((a, b) => a.id - b.id).map(i => i.qty + '× ' + itemName(i)).join(lang === 'en' ? ', ' : '، ');
  const car = [o.car_plate && t('plate') + ' ' + o.car_plate, o.car_color].filter(Boolean).join(' — ');
  showNote(t('carNewT')(o.order_no), `${car}\n${items}\n${t('totalLbl')}: ${money(o.total)}`, 'order-' + o.id, { id: o.id });
}

function tone(freq, start, dur, vol = 0.25, type = 'sine') {
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.value = freq; o.connect(g); g.connect(audioCtx.destination);
  const t = audioCtx.currentTime + start;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.start(t); o.stop(t + dur);
}
function beep() {
  if (!audioCtx) return;
  [0, 0.25, 0.5].forEach(t => tone(880, t, 0.2));
}
// نغمة مميزة لطلبات السيارات (بوق مزدوج)
function carHorn() {
  if (!audioCtx) return;
  [0, 0.45].forEach(t => { tone(440, t, 0.32, 0.22, 'square'); tone(554, t, 0.32, 0.15, 'square'); });
  [1.0, 1.2, 1.4].forEach(t => tone(988, t, 0.15));
}

// ---------- توفر الأصناف ----------
async function openStock() {
  const { data, error } = await sb.from('menu_items').select('id,name,name_en,available').eq('active', true).order('sort_order');
  if (error) return toast(errMsg(error), 'error');
  document.getElementById('stockList').innerHTML = data.map(i => `<label class="check" style="padding:8px 0;border-bottom:1px solid var(--line)">
    <input type="checkbox" ${i.available ? 'checked' : ''} onchange="setAvail(${i.id}, this.checked)"> ${esc(lang === 'en' && i.name_en ? i.name_en : i.name)}</label>`).join('');
  document.getElementById('stockModal').classList.remove('hidden');
}
async function setAvail(id, v) {
  const { error } = await sb.rpc('set_item_available', { p_item_id: id, p_available: v });
  toast(error ? errMsg(error) : (v ? t('nowAvail') : t('nowOut')), error ? 'error' : 'success');
}

init();
