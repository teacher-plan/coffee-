// شاشة الكاشير: استقبال الطلبات لحظياً وإدارة حالتها والدفع — تدعم العربية والإنجليزية
let me, settings, orders = [], services = [], filter = 'all', known = null, audioCtx = null, reloadT = null;
let lang = localStorage.getItem('cashierLang') || 'ar', enNames = {};

// ---------- اللغة ----------
const T = {
  ar: {
    install: '📲 تثبيت التطبيق', newOrder: '＋ طلب جديد', stock: '📦 توفر الأصناف', admin: 'لوحة الإدارة', logout: 'خروج', pwd: '🔑 كلمة المرور', printer: '🖨 الطابعة', printerTitle: 'إعداد الطابعة',
    fAll: 'الكل', fTables: '🪑 طاولات', fCars: '🚗 سيارات', fTakeaway: '🥡 سفري', connecting: '● جارٍ الاتصال…',
    live: '● متصل — التحديث لحظي', reconnecting: '● إعادة الاتصال…',
    colNew: '🆕 جديد', colPrep: '💵 بانتظار الدفع', colReady: '✅ جاهز للتسليم', payHint: 'اختر طريقة الدفع لإنهاء الطلب', finish: '✓ إنهاء الطلب', till: 'صندوق اليوم', doneToday: 'طلبات اليوم المنتهية',
    thType: 'النوع', thTime: 'الوقت', thTotal: 'الإجمالي', thStatus: 'الحالة', thPay: 'الدفع',
    stockTitle: 'توفر الأصناف', stockHint: 'الصنف غير المتوفر يظهر للزبائن "نفد" ولا يمكن طلبه.',
    none: 'لا يوجد', title: 'شاشة الكاشير', table: 'طاولة', takeaway: '🥡 سفري', min: 'د',
    bill: '🧾 طلب الحساب', waiter: '🙋 نداء',
    collected: 'إجمالي المحصّل', unpaidSum: 'غير مدفوع', ordersCount: 'عدد الطلبات',
    startPrep: '✋ استلام الطلب', shiftTap: '👆 اضغط هنا لبدء العمل', shiftHint: 'يشغّل صوت الرنين والإشعارات — الجهاز سيرنّ مع كل طلب حتى يتم استلامه',
    pendingBar: n => `🔔 ${n === 1 ? 'طلب جديد بانتظار الاستلام' : n + ' طلبات جديدة بانتظار الاستلام'} — اضغط «استلام الطلب»`, tableNewT: (n, tb) => `🪑 طلب جديد #${n} — طاولة ${tb}`, markReady: '✓ جاهز', delivered: '📦 تم التسليم', print: '🖨 طباعة', cancel: 'إلغاء',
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
    install: '📲 Install app', newOrder: '＋ New order', stock: '📦 Item stock', admin: 'Admin panel', logout: 'Log out', pwd: '🔑 Password', printer: '🖨 Printer', printerTitle: 'Printer setup',
    fAll: 'All', fTables: '🪑 Tables', fCars: '🚗 Cars', fTakeaway: '🥡 Takeaway', connecting: '● Connecting…',
    live: '● Connected — live updates', reconnecting: '● Reconnecting…',
    colNew: '🆕 New', colPrep: '💵 Awaiting payment', colReady: '✅ Ready to serve', payHint: 'Choose the payment method to complete the order', finish: '✓ Complete order', till: "Today's till", doneToday: "Today's completed orders",
    thType: 'Type', thTime: 'Time', thTotal: 'Total', thStatus: 'Status', thPay: 'Payment',
    stockTitle: 'Item stock', stockHint: 'Unavailable items show as "Sold out" to customers and cannot be ordered.',
    none: 'None', title: 'Cashier', table: 'Table', takeaway: '🥡 Takeaway', min: 'min',
    bill: '🧾 Bill request', waiter: '🙋 Waiter call',
    collected: 'Total collected', unpaidSum: 'Unpaid', ordersCount: 'Orders',
    startPrep: '✋ Accept order', shiftTap: '👆 Tap here to start your shift', shiftHint: 'Turns on ringing and notifications — the device will ring for every order until it is accepted',
    pendingBar: n => `🔔 ${n === 1 ? '1 new order waiting' : n + ' new orders waiting'} — tap “Accept order”`, tableNewT: (n, tb) => `🪑 New order #${n} — Table ${tb}`, markReady: '✓ Ready', delivered: '📦 Delivered', print: '🖨 Print', cancel: 'Cancel',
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
const itemName = i => (lang === 'en' && enNames[i.item_id] && (enNames[i.item_id] + (i.size_en ? ' - ' + i.size_en : ''))) || i.item_name;

function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
  document.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.dataset.i18n));
  document.getElementById('langBtn').textContent = lang === 'en' ? 'عربي' : 'EN';
  updateAlertBtn();
}
function toggleLang() {
  lang = lang === 'en' ? 'ar' : 'en';
  localStorage.setItem('cashierLang', lang);
  applyLang(); render();
}

// الدخول برابط الكاشير الثابت: cashier.html#u=اسم_المستخدم&k=المفتاح — بلا تسجيل دخول، والجلسة تبقى محفوظة على الجهاز
async function cashierAccess() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);   // لا يبقى المفتاح في شريط العنوان
  const fail = () => { document.getElementById('noAccess').classList.remove('hidden'); document.getElementById('startShift')?.remove(); throw new Error('no access'); };
  const staffOf = async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return null;
    const { data } = await sb.from('staff').select('*').eq('user_id', session.user.id).maybeSingle();
    return data && data.active && ['admin', 'cashier'].includes(data.role) ? data : null;
  };
  let staff = await staffOf();
  if (!staff && h.get('u') && h.get('k')) {
    await sb.auth.signOut({ scope: 'local' });
    const { error } = await sb.auth.signInWithPassword({ email: h.get('u').toLowerCase() + '@staff.graos', password: h.get('k') });
    if (!error) staff = await staffOf();
  }
  return staff || fail();
}

// إن فُقد الجزء السري من الرابط (#u=…&k=…) يستطيع الكاشير لصق الرابط كاملاً هنا
function useLink() {
  const v = document.getElementById('linkIn').value.trim(), i = v.indexOf('#');
  const h = new URLSearchParams(i >= 0 ? v.slice(i + 1) : '');
  if (!h.get('u') || !h.get('k')) { document.getElementById('linkErr').textContent = 'الرابط ناقص: يجب أن ينتهي بـ #u=…&k=…'; return; }
  location.hash = h.toString(); location.reload();
}

async function init() {
  applyLang();
  me = await cashierAccess();
  settings = await loadSettings();
  document.getElementById('cafeName').textContent = settings.cafe_name;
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
  skipShiftGate();
  subscribePush();
  setInterval(alarmTick, 1000);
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
  // إشعار نظام لكل طلب جديد (والرنين المستمر يتولاه alarmTick حتى الاستلام)
  orders.filter(x => fresh.includes(x.id)).forEach(notifyOrder);
  if (fresh.length) alarmTick(true);
  else if (freshSvc.length) beep();
  known = new Set([...orders.map(x => x.id), ...services.map(r => 's' + r.id)]);
  render(fresh);
}

function whereOf(o) {
  return o.order_type === 'dine_in' ? '🪑 ' + t('table') + ' ' + esc(o.table_label)
    : o.order_type === 'car' ? (lang === 'en' ? '🚗 ' + esc(carEn(o))
      : '🚗 ' + esc(carAr(o)) + (carEn(o) !== carAr(o) ? `<small class="car-en" dir="ltr">${esc(carEn(o))}</small>` : '')) : t('takeaway');
}

function render(fresh = []) {
  const list = orders.filter(o => filter === 'all' || o.order_type === filter);
  // سير مبسّط: جديد ← (استلام) ← بانتظار الدفع ← (الدفع) ← منتهٍ
  for (const st of ['new', 'preparing']) {
    const arr = list.filter(o => st === 'new' ? o.status === 'new' : ['preparing', 'ready'].includes(o.status));
    document.getElementById('c-' + st).textContent = arr.length;
    document.getElementById('col-' + st).innerHTML = arr.map(o => cardHTML(o, fresh.includes(o.id))).join('') || `<div class="empty">${t('none')}</div>`;
  }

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
  return `<div class="pay-grid"><button class="btn ok" onclick="pay('${o.id}','cash')">${t('cashBtn')}</button>
    <button class="btn" onclick="pay('${o.id}','card')">${t('cardBtn')}</button><button class="btn" onclick="pay('${o.id}','transfer')">${t('transferBtn')}</button></div>`;
}

function cardHTML(o, isFresh) {
  const mins = minutesAgo(o.created_at);
  const isNew = o.status === 'new', unpaid = o.payment_status === 'unpaid';
  return `<div class="order ${o.status} ${o.status === 'new' ? 'ringing' : ''}">
    <div class="head"><span class="no num">#${o.order_no}</span><span class="where">${whereOf(o)}</span><span class="spacer"></span>
      <span class="${mins >= 15 && o.status !== 'ready' ? 'late' : 'muted'} small">${timeOf(o.created_at)} · ${mins} ${t('min')}</span></div>
    ${o.customer_name || o.customer_phone ? `<div class="small muted">${esc(o.customer_name || '')} ${o.customer_phone ? '<span class="num">' + esc(o.customer_phone) + '</span>' : ''}</div>` : ''}
    <ul>${o.order_items.sort((a, b) => a.id - b.id).map(i => `<li><b>${i.qty}×</b> ${esc(itemName(i))}${i.notes ? ` <small>(${esc(i.notes)})</small>` : ''}</li>`).join('')}</ul>
    ${o.notes ? `<div class="note">📝 ${esc(o.notes)}</div>` : ''}
    <div class="row"><b class="num">${money(o.total)}</b><span class="badge ${o.payment_status}">${o.payment_status === 'paid' ? t('paid') + ' · ' + t('pay')[o.payment_method] : t('unpaid')}</span></div>
    <div class="acts">
      ${isNew ? `<button class="btn main-act accept-btn" onclick="setStatus('${o.id}','preparing')">${t('startPrep')}</button>`
        : unpaid ? `<div class="small muted">${t('payHint')}</div>${payButtons(o)}`
        : `<button class="btn main-act primary" onclick="setStatus('${o.id}','delivered')">${t('finish')}</button>`}
      <div class="sub-acts"><button class="btn sm" onclick="printOrder('${o.id}')">${t('print')}</button>
      ${o.status === 'new' ? `<span class="spacer"></span><button class="btn sm danger" onclick="cancelOrder('${o.id}')">${t('cancel')}</button>` : ''}</div>
    </div></div>`;
}

async function update(id, patch) {
  const { error } = await sb.from('orders').update(patch).eq('id', id);
  if (error) { toast(errMsg(error), 'error'); return false; }
  const o = orders.find(x => x.id === id); Object.assign(o, patch); render(); return true;
}

function setStatus(id, status) { return update(id, { status }).then(ok => { alarmTick(); return ok; }); }

function pay(id, method) {
  const o = orders.find(x => x.id === id);
  if (!confirm(t('confirmPay')(money(o.total), t('pay')[method], o.order_no))) return;
  // الدفع يُنهي الطلب مباشرة وينقله إلى طلبات اليوم المنتهية
  const patch = { payment_status: 'paid', payment_method: method };
  if (o.status !== 'new') patch.status = 'delivered';
  update(id, patch).then(ok => {
    if (!ok) return;
    toast(t('payDone'), 'success');
    // بعد تحديد طريقة الدفع: تُطبع الفاتورة مباشرة، ويُفتح الدرج مع الدفع النقدي (في أمر الطباعة نفسه)
    const drawer = method === 'cash' && localStorage.getItem('cashDrawer') === '1';
    if (localStorage.getItem('autoPrint') !== '0') printOrder(id, { drawer });
    else if (drawer) openCashDrawer();
    if (patch.status) reload();
  });
}

function cancelOrder(id) {
  const reason = prompt(t('cancelReason'), t('cancelDefault'));
  if (reason === null) return;
  update(id, { status: 'cancelled', cancel_reason: reason || null });
}

// الطباعة: مباشرة عبر RawBT (الافتراضي على أندرويد) أو نافذة الطباعة العادية
const isAndroid = /Android/i.test(navigator.userAgent);
const printMode = () => localStorage.getItem('printMode') || (isAndroid ? 'direct' : 'dialog');
function printOrder(id, opts = {}) {
  const o = orders.find(x => x.id === id), items = [...o.order_items].sort((a, b) => a.id - b.id);
  if (printMode() === 'direct') printReceiptDirect(o, items, settings, opts).catch(e => toast(errMsg(e), 'error'));
  else { if (opts.drawer) openCashDrawer(); printReceipt(o, items, settings); }
}
function openPrinter() {
  const m = printMode(), en = lang === 'en';
  document.getElementById('printerBody').innerHTML = `
    <label class="pmode"><input type="radio" name="pm" value="direct" ${m === 'direct' ? 'checked' : ''} onchange="setPrintMode(this.value)">
      <span><b>${en ? 'Direct print — one tap (RawBT)' : 'طباعة مباشرة بضغطة واحدة (RawBT)'}</b>
      <small>${en ? 'For the Android tablet with the receipt printer. The receipt prints straight away, no print window.' : 'لتابلت أندرويد مع طابعة الفواتير. تخرج الفاتورة فوراً بدون نافذة الطباعة.'}</small></span></label>
    <label class="pmode"><input type="radio" name="pm" value="dialog" ${m === 'dialog' ? 'checked' : ''} onchange="setPrintMode(this.value)">
      <span><b>${en ? 'Normal print window' : 'نافذة الطباعة العادية'}</b>
      <small>${en ? 'For a computer, or any device with a regular printer.' : 'للكمبيوتر أو أي جهاز بطابعة عادية.'}</small></span></label>
    <label style="margin-top:12px">${en ? 'Print width (must match RawBT)' : 'عرض الطباعة (يجب أن يطابق إعداد RawBT)'}</label>
    <select onchange="localStorage.setItem('paperDots', this.value); toast('${en ? 'Saved' : 'تم الحفظ'}', 'success')">
      ${[['576', en ? '80mm — 576 dots (recommended)' : '80مم — 576 نقطة (الموصى به)'], ['512', en ? '80mm narrow — 512 dots' : '80مم ضيّق — 512 نقطة'], ['384', en ? '58mm — 384 dots' : '58مم — 384 نقطة']]
        .map(([v, l]) => `<option value="${v}" ${(localStorage.getItem('paperDots') || '576') === v ? 'selected' : ''}>${l}</option>`).join('')}
    </select>
    <label style="margin-top:12px">${en ? 'Start the receipt higher (trial — works only if the printer supports reverse feed)' : 'رفع بداية الفاتورة للأعلى (تجريبي — يعمل فقط إذا دعمت الطابعة سحب الورق للخلف)'}</label>
    <select onchange="localStorage.setItem('topTrim', this.value); toast('${en ? 'Saved — print a test' : 'تم الحفظ — اطبع فاتورة تجريبية'}', 'success')">
      ${[['0', en ? 'Off' : 'بدون'], ['1', en ? '1 line' : 'سطر واحد'], ['2', en ? '2 lines' : 'سطران'], ['3', en ? '3 lines' : '3 أسطر']]
        .map(([v, l]) => `<option value="${v}" ${(localStorage.getItem('topTrim') || '0') === v ? 'selected' : ''}>${l}</option>`).join('')}
    </select>
    <label class="check" style="margin-top:12px"><input type="checkbox" ${localStorage.getItem('autoPrint') !== '0' ? 'checked' : ''}
      onchange="localStorage.setItem('autoPrint', this.checked ? '1' : '0'); toast('${en ? 'Saved' : 'تم الحفظ'}', 'success')">
      ${en ? 'Print the receipt automatically after choosing the payment method' : 'اطبع الفاتورة تلقائياً بعد اختيار طريقة الدفع'}</label>
    <button class="btn primary block" style="margin-top:10px" onclick="testPrint()">${en ? '🧾 Test print' : '🧾 طباعة تجريبية'}</button>
    <h3 style="margin-top:18px">${en ? '💵 Cash drawer' : '💵 درج النقود'}</h3>
    <label class="check"><input type="checkbox" ${localStorage.getItem('cashDrawer') === '1' ? 'checked' : ''}
      onchange="localStorage.setItem('cashDrawer', this.checked ? '1' : '0'); toast(this.checked ? '${en ? 'Drawer opens on cash payment' : 'سينفتح الدرج عند الدفع نقداً'}' : '${en ? 'Drawer off' : 'تم إيقاف فتح الدرج'}', 'success')">
      ${en ? 'Open the drawer when paying cash' : 'افتح الدرج تلقائياً عند الدفع نقداً'}</label>
    <button class="btn block" style="margin-top:6px" onclick="openCashDrawer()">${en ? 'Open drawer now (test)' : 'افتح الدرج الآن (تجربة)'}</button>
    <p class="small muted">${en ? 'Works when the drawer cable is plugged into the printer (port marked DK or Cash Drawer), with direct print set up.' : 'يعمل عندما يكون سلك الدرج موصولاً بالطابعة (المنفذ المكتوب عليه DK أو Cash Drawer)، ومع إعداد الطباعة المباشرة.'}</p>
    <p class="small muted" style="margin-top:12px">${en
      ? 'First time: install RawBT from Google Play, choose Network, enter the printer IP with port 9100. In RawBT settings set the paper width to 80mm (576 dots); it is 58mm by default.'
      : 'أول مرة: ثبّت تطبيق RawBT من Google Play، واختر Network، واكتب عنوان IP الطابعة والمنفذ 9100. وفي إعدادات RawBT اجعل عرض الورق 80mm (576 نقطة)، فهو 58mm افتراضياً.'}</p>`;
  document.getElementById('printerModal').classList.remove('hidden');
}
function setPrintMode(v) { localStorage.setItem('printMode', v); toast(v === 'direct' ? (lang === 'en' ? 'Direct print on' : 'تم تفعيل الطباعة المباشرة') : (lang === 'en' ? 'Print window on' : 'تم اختيار نافذة الطباعة'), 'success'); }
function testPrint() {
  const now = new Date().toISOString();
  const o = { order_no: 0, order_type: 'dine_in', table_label: '—', created_at: now, subtotal: 1.5, vat_amount: 0, total: 1.5, payment_status: 'paid', payment_method: 'cash', notes: lang === 'en' ? 'Test print' : 'طباعة تجريبية' };
  const items = [{ qty: 1, item_name: lang === 'en' ? 'Test item' : 'صنف تجريبي', line_total: 1.5 }];
  if (printMode() === 'direct') printReceiptDirect(o, items, settings).catch(e => toast(errMsg(e), 'error'));
  else printReceipt(o, items, settings);
}

async function doneService(id) {
  const { error } = await sb.from('service_requests').update({ status: 'done' }).eq('id', id);
  if (error) return toast(errMsg(error), 'error');
  services = services.filter(r => r.id !== id); render();
}

// ---------- التنبيهات: صوت + إشعارات النظام لطلبات السيارات ----------
let wakeLock = null;
async function enableSound() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  await audioCtx.resume().catch(() => {});
  let perm = 'unsupported';
  if ('Notification' in window) {
    perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  }
  keepAwake();
  localStorage.setItem('cashierAlerts', '1');
  if (perm === 'granted') {
    subscribePush();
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
// اشتراك الجهاز في إشعارات الدفع: تصل حتى لو كان التطبيق مغلقاً أو في الخلفية
async function subscribePush() {
  try {
    if (!('PushManager' in window) || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob(VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = sub.toJSON();
    const { data: { session } } = await sb.auth.getSession();
    const { error } = await sb.from('push_subscriptions').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_id: session.user.id, kind: 'orders' }, { onConflict: 'endpoint,kind' });
    if (error) throw error;
    localStorage.setItem('pushOk', j.endpoint);
  } catch (e) { console.warn('push', e); localStorage.removeItem('pushOk'); }
  updateAlertBtn();
}
// عند استلام كل الطلبات: إزالة إشعارات الطلبات الجديدة من شاشة الجهاز
async function clearPushNotes() {
  try { const reg = await navigator.serviceWorker.getRegistration(); (await reg?.getNotifications({ tag: 'graos-new' }))?.forEach(n => n.close()); } catch (e) {}
}

function updateAlertBtn() {
  const b = document.getElementById('soundBtn'); if (!b) return;
  const notif = 'Notification' in window && Notification.permission === 'granted';
  const sound = audioCtx && audioCtx.state === 'running';
  const push = !('PushManager' in window) || !!localStorage.getItem('pushOk');   // الرنين خارج التطبيق مسجّل
  b.textContent = notif && push ? t('tapSound') : t('enableAlerts');
  b.classList.toggle('primary', true);
  b.classList.toggle('hidden', !!(sound && notif && push));   // كل شيء مفعّل: لا داعي للزر
}
// منع إطفاء الشاشة أثناء العمل (إن كان الجهاز يدعم ذلك)
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => wakeLock = null); } } catch (e) {}
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (localStorage.getItem('cashierAlerts')) keepAwake();
  if (audioCtx && audioCtx.state !== 'running') audioCtx.resume().then(updateAlertBtn).catch(() => {});
  reload();
});
// أي لمسة على الشاشة تعيد تشغيل الصوت إن أوقفه النظام
document.addEventListener('pointerdown', () => { if (audioCtx && audioCtx.state !== 'running') audioCtx.resume().then(updateAlertBtn).catch(() => {}); });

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
function notifyOrder(o) {
  const items = [...(o.order_items || [])].sort((a, b) => a.id - b.id).map(i => i.qty + '× ' + itemName(i)).join(lang === 'en' ? ', ' : '، ');
  if (o.order_type === 'car') {
    const car = lang === 'en' ? carEn(o) : carAr(o) + (carEn(o) !== carAr(o) ? '\n' + carEn(o) : '');
    showNote(t('carNewT')(o.order_no), `${car}\n${items}\n${t('totalLbl')}: ${money(o.total)}`, 'order-' + o.id, { id: o.id });
  } else {
    showNote(t('tableNewT')(o.order_no, o.table_label || ''), `${items}\n${t('totalLbl')}: ${money(o.total)}`, 'order-' + o.id, { id: o.id });
  }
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
// ---------- الرنين المستمر حتى استلام الطلب ----------
let alarmT = null, lastRing = 0;
function pendingNew() { return orders.filter(o => o.status === 'new'); }
function ringOnce() {
  if (!audioCtx || audioCtx.state !== 'running') return;
  // رنين هاتف مزعج: نغمتان متناوبتان بموجة مربعة وبصوت عالٍ
  for (let k = 0; k < 6; k++) {
    tone(k % 2 ? 1400 : 1050, k * 0.16, 0.14, 0.5, 'square');
  }
  [1.15, 1.31, 1.47].forEach(t0 => tone(1760, t0, 0.12, 0.45, 'square'));
  if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]);
}
// يُستدعى كل ثانيتين، وفور وصول طلب أو استلامه
function alarmTick(now = false) {
  const n = pendingNew().length;
  const bar = document.getElementById('alarmBar');
  bar.classList.toggle('hidden', !n);
  if (n) bar.textContent = t('pendingBar')(n);
  document.title = n ? (Math.floor(Date.now() / 1000) % 2 ? '🔔🔔 ' : '') + `(${n}) ` + t('title') : t('title');
  if (n && (now || Date.now() - lastRing > 2300)) { lastRing = Date.now(); ringOnce(); }
  if (!n && navigator.vibrate) navigator.vibrate(0);
  if (!n && alarmTick.had) clearPushNotes();
  alarmTick.had = n > 0;
}
// إذا كانت التنبيهات مفعّلة ومسجّلة على هذا الجهاز: لا داعي لشاشة «ابدأ العمل» بعد كل تحديث.
// الإشعارات ترنّ وحدها، وصوت الصفحة يُفعَّل بصمت مع أول لمسة في أي مكان.
function skipShiftGate() {
  const ready = 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem('pushOk');
  if (!ready) return;
  document.getElementById('startShift')?.classList.add('hidden');
  const unlock = async () => {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    await audioCtx.resume().catch(() => {});
    keepAwake(); updateAlertBtn();
  };
  addEventListener('pointerdown', unlock, { once: true });
}
function startShift() {
  document.getElementById('startShift').classList.add('hidden');
  sessionStorage.setItem('shiftStarted', '1');
  enableSound().then(() => alarmTick(true));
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
