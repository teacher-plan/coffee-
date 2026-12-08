// شاشة الكاشير: استقبال الطلبات لحظياً وإدارة حالتها والدفع
let me, settings, orders = [], services = [], filter = 'all', known = null, audioCtx = null, reloadT = null;

async function init() {
  me = await requireRole(['admin', 'cashier']);
  settings = await loadSettings();
  document.getElementById('cafeName').textContent = settings.cafe_name;
  document.getElementById('who').textContent = me.full_name + ' (' + ROLE_LABELS[me.role] + ')';
  if (me.role === 'admin') document.getElementById('adminLink').classList.remove('hidden');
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
      el.textContent = st === 'SUBSCRIBED' ? '● متصل — التحديث لحظي' : '● إعادة الاتصال…';
      el.style.color = st === 'SUBSCRIBED' ? 'var(--ok)' : 'var(--warn)';
    });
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
  if (known && (fresh.length || services.some(r => !known.has('s' + r.id)))) beep();
  known = new Set([...orders.map(x => x.id), ...services.map(r => 's' + r.id)]);
  render(fresh);
}

function whereOf(o) {
  return o.order_type === 'dine_in' ? '🪑 طاولة ' + esc(o.table_label)
    : o.order_type === 'car' ? '🚗 ' + esc(o.car_plate) + (o.car_color ? ' — ' + esc(o.car_color) : '') : '🥡 سفري';
}

function render(fresh = []) {
  const list = orders.filter(o => filter === 'all' || o.order_type === filter);
  for (const st of ['new', 'preparing', 'ready']) {
    const arr = list.filter(o => o.status === st);
    document.getElementById('c-' + st).textContent = arr.length;
    document.getElementById('col-' + st).innerHTML = arr.map(o => cardHTML(o, fresh.includes(o.id))).join('') || '<div class="empty">لا يوجد</div>';
  }
  const n = orders.filter(o => o.status === 'new').length;
  document.title = (n ? `(${n}) ` : '') + 'شاشة الكاشير';

  document.getElementById('svcBar').innerHTML = services.map(r =>
    `<button class="btn" onclick="doneService(${r.id})">${r.request_type === 'bill' ? '🧾 طلب الحساب' : '🙋 نداء'} — طاولة ${esc(r.table_label)} <small>(${minutesAgo(r.created_at)} د) ✓</small></button>`).join('');

  const today = muscatDate();
  const done = orders.filter(o => ['delivered', 'cancelled'].includes(o.status) && o.business_date === today).reverse();
  document.getElementById('doneRows').innerHTML = done.map(o => `<tr>
    <td><b>${o.order_no}</b></td><td>${whereOf(o)}</td><td>${fmtTime(o.created_at)}</td><td class="num">${omr(o.total)}</td>
    <td><span class="badge ${o.status}">${STATUS_LABELS[o.status]}</span></td>
    <td>${o.status === 'cancelled' ? '—' : o.payment_status === 'paid' ? `<span class="badge paid">${PAY_LABELS[o.payment_method]}</span>` : payButtons(o)}</td>
    <td><button class="btn sm" onclick="printOrder('${o.id}')">🖨</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">لا يوجد</td></tr>';

  // ملخص الصندوق
  const todays = orders.filter(o => o.business_date === today && o.status !== 'cancelled');
  const paid = todays.filter(o => o.payment_status === 'paid');
  const sum = a => a.reduce((s, o) => s + Number(o.total), 0);
  document.getElementById('todayLabel').textContent = today;
  document.getElementById('cashStats').innerHTML = [
    ['إجمالي المحصّل', sum(paid)],
    ['نقداً', sum(paid.filter(o => o.payment_method === 'cash'))],
    ['بطاقة', sum(paid.filter(o => o.payment_method === 'card'))],
    ['تحويل', sum(paid.filter(o => o.payment_method === 'transfer'))],
    ['غير مدفوع', sum(todays.filter(o => o.payment_status === 'unpaid'))],
  ].map(([k, v]) => `<div class="stat"><div class="muted small">${k}</div><div class="v num">${omr(v)}</div></div>`).join('') +
    `<div class="stat"><div class="muted small">عدد الطلبات</div><div class="v num">${todays.length}</div></div>`;
}

function payButtons(o) {
  return `<span class="row" style="gap:4px"><button class="btn sm ok" onclick="pay('${o.id}','cash')">💵 نقداً</button>
    <button class="btn sm" onclick="pay('${o.id}','card')">💳 بطاقة</button><button class="btn sm" onclick="pay('${o.id}','transfer')">📲 تحويل</button></span>`;
}

function cardHTML(o, isFresh) {
  const mins = minutesAgo(o.created_at);
  const next = { new: ['preparing', '▶ بدء التحضير'], preparing: ['ready', '✓ جاهز'], ready: ['delivered', '📦 تم التسليم'] }[o.status];
  return `<div class="order ${o.status} ${isFresh ? 'flash' : ''}">
    <div class="head"><span class="no num">#${o.order_no}</span><span class="where">${whereOf(o)}</span><span class="spacer"></span>
      <span class="${mins >= 15 && o.status !== 'ready' ? 'late' : 'muted'} small">${fmtTime(o.created_at)} · ${mins} د</span></div>
    ${o.customer_name || o.customer_phone ? `<div class="small muted">${esc(o.customer_name || '')} ${o.customer_phone ? '<span class="num">' + esc(o.customer_phone) + '</span>' : ''}</div>` : ''}
    <ul>${o.order_items.sort((a, b) => a.id - b.id).map(i => `<li><b>${i.qty}×</b> ${esc(i.item_name)}${i.notes ? ` <small>(${esc(i.notes)})</small>` : ''}</li>`).join('')}</ul>
    ${o.notes ? `<div class="note">📝 ${esc(o.notes)}</div>` : ''}
    <div class="row"><b class="num">${omr(o.total)}</b><span class="badge ${o.payment_status}">${o.payment_status === 'paid' ? 'مدفوع · ' + PAY_LABELS[o.payment_method] : 'غير مدفوع'}</span></div>
    <div class="acts">
      <button class="btn sm primary" onclick="setStatus('${o.id}','${next[0]}')">${next[1]}</button>
      ${o.payment_status === 'unpaid' ? payButtons(o) : ''}
      <button class="btn sm" onclick="printOrder('${o.id}')">🖨 طباعة</button>
      ${o.status === 'new' ? `<button class="btn sm danger" onclick="cancelOrder('${o.id}')">إلغاء</button>` : ''}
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
  if (!confirm(`تأكيد استلام ${omr(o.total)} — ${PAY_LABELS[method]} للطلب #${o.order_no}؟`)) return;
  update(id, { payment_status: 'paid', payment_method: method }).then(ok => ok && toast('تم تسجيل الدفع', 'success'));
}

function cancelOrder(id) {
  const reason = prompt('سبب الإلغاء (يظهر للزبون):', 'نفاد أحد الأصناف');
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

// ---------- التنبيه الصوتي ----------
function enableSound() {
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  audioCtx.resume(); beep();
  const b = document.getElementById('soundBtn'); b.textContent = '🔔 التنبيه مفعّل'; b.disabled = true;
}
function beep() {
  if (!audioCtx) return;
  [0, 0.25, 0.5].forEach(t => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
    g.gain.setValueAtTime(0.25, audioCtx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + t + 0.2);
    o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.2);
  });
}

// ---------- توفر الأصناف ----------
async function openStock() {
  const { data, error } = await sb.from('menu_items').select('id,name,available').eq('active', true).order('sort_order');
  if (error) return toast(errMsg(error), 'error');
  document.getElementById('stockList').innerHTML = data.map(i => `<label class="check" style="padding:8px 0;border-bottom:1px solid var(--line)">
    <input type="checkbox" ${i.available ? 'checked' : ''} onchange="setAvail(${i.id}, this.checked)"> ${esc(i.name)}</label>`).join('');
  document.getElementById('stockModal').classList.remove('hidden');
}
async function setAvail(id, v) {
  const { error } = await sb.rpc('set_item_available', { p_item_id: id, p_available: v });
  toast(error ? errMsg(error) : (v ? 'أصبح متوفراً' : 'تم وضعه "نفد"'), error ? 'error' : 'success');
}

init();
