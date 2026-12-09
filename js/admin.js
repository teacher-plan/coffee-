// لوحة الإدارة والمحاسب
let me, settings, tab = 'sales', cats = [], items = [], lastOrders = [];
const isAdmin = () => me.role === 'admin';

async function init() {
  me = await requireRole(['admin', 'accountant']);
  settings = await loadSettings();
  document.getElementById('cafeName').textContent = settings.cafe_name + ' — الإدارة';
  document.getElementById('who').textContent = me.full_name + ' (' + ROLE_LABELS[me.role] + ')';
  if (isAdmin()) document.getElementById('cashierLink').classList.remove('hidden');
  else document.querySelectorAll('[data-admin]').forEach(b => b.remove());
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab));
  document.querySelectorAll('#presets button').forEach(b => b.onclick = () => setPreset(b.dataset.p));
  ['dFrom', 'dTo'].forEach(id => document.getElementById(id).onchange = () =>
    document.querySelectorAll('#presets button').forEach(x => x.classList.remove('active')));
  setPreset('today');
}

function showTab(t) {
  tab = t;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  document.querySelectorAll('main > section').forEach(s => s.classList.toggle('hidden', s.id !== 'tab-' + t));
  document.getElementById('rangeBox').classList.toggle('hidden', !['sales', 'orders'].includes(t));
  loadTab();
}

function setPreset(p) {
  const today = muscatDate();
  let from = today, to = today;
  if (p === 'yesterday') from = to = addDays(today, -1);
  else if (p === '7') from = addDays(today, -6);
  else if (p === '30') from = addDays(today, -29);
  else if (p === 'month') from = today.slice(0, 8) + '01';
  document.getElementById('dFrom').value = from; document.getElementById('dTo').value = to;
  document.querySelectorAll('#presets button').forEach(b => b.classList.toggle('active', b.dataset.p === p));
  loadTab();
}

function range() {
  let f = document.getElementById('dFrom').value, t = document.getElementById('dTo').value;
  if (f > t) [f, t] = [t, f];
  return [f, t];
}

function loadTab() {
  ({ sales: loadSales, orders: loadOrders, menu: loadMenu, tables: loadTables, staff: loadStaff, settings: loadSettingsForm })[tab]();
}

// ======================= المبيعات =======================
async function loadSales() {
  const [from, to] = range();
  const { data: r, error } = await sb.rpc('sales_report', { p_from: from, p_to: to });
  if (error) return toast(errMsg(error), 'error');
  document.getElementById('printTitle').textContent = `${settings.cafe_name} — تقرير المبيعات من ${from} إلى ${to}`;
  const tile = (k, v, cls = '') => `<div class="tile ${cls}"><div class="k">${k}</div><div class="v num">${v}</div></div>`;
  document.getElementById('tiles').innerHTML =
    tile('إجمالي المبيعات', omr(r.total_sales), 'hero') +
    tile('الطلبات المدفوعة', r.paid_orders) +
    tile('متوسط قيمة الطلب', omr(r.avg_order)) +
    (Number(r.total_vat) > 0 ? tile('ضريبة القيمة المضافة المحصّلة', omr(r.total_vat)) : '') +
    tile(`غير مدفوع (${r.unpaid_orders} طلب)`, omr(r.unpaid_amount)) +
    tile('طلبات ملغاة', r.cancelled);

  // الرسم البياني: كل الأيام في الفترة حتى لو كانت صفراً
  const days = []; for (let d = from; d <= to && days.length < 92; d = addDays(d, 1)) days.push(d);
  const map = Object.fromEntries(r.by_day.map(x => [x.day, x]));
  const card = document.getElementById('chartCard');
  card.classList.toggle('hidden', days.length < 2);
  const max = Math.max(...days.map(d => Number(map[d]?.amount || 0)), 0.001);
  const tip = document.getElementById('tip');
  document.getElementById('chart').innerHTML = days.map(d => {
    const v = Number(map[d]?.amount || 0), c = map[d]?.count || 0;
    return `<div class="bar" data-tip="${d}: ${omr(v)} — ${c} طلب"><span style="height:${(v / max) * 100}%"></span></div>`;
  }).join('');
  const step = Math.ceil(days.length / 10);
  document.getElementById('xlabels').innerHTML = days.map((d, k) => `<div>${k % step === 0 ? d.slice(5) : ''}</div>`).join('');
  document.querySelectorAll('#chart .bar').forEach(b => {
    b.onmousemove = e => { tip.textContent = b.dataset.tip; tip.style.left = e.clientX + 12 + 'px'; tip.style.top = e.clientY - 34 + 'px'; tip.classList.remove('hidden'); };
    b.onmouseleave = () => tip.classList.add('hidden');
  });

  const total = Number(r.total_sales) || 1;
  const pct = v => (Number(v) / total * 100).toFixed(0) + '%';
  document.getElementById('byPay').innerHTML = '<tr><th>الطريقة</th><th>المبلغ</th><th>النسبة</th></tr>' +
    (Object.entries(r.by_payment).map(([k, v]) => `<tr><td>${PAY_LABELS[k] || k}</td><td class="num">${omr(v)}</td><td class="num">${pct(v)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">لا توجد مبيعات</td></tr>');
  document.getElementById('byType').innerHTML = '<tr><th>النوع</th><th>الطلبات</th><th>المبلغ</th></tr>' +
    (Object.entries(r.by_type).map(([k, v]) => `<tr><td>${TYPE_LABELS[k]}</td><td class="num">${v.count}</td><td class="num">${omr(v.amount)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">لا توجد مبيعات</td></tr>');
  document.getElementById('topItems').innerHTML = '<tr><th>#</th><th>الصنف</th><th>الكمية</th><th>المبلغ</th></tr>' +
    (r.top_items.map((x, k) => `<tr><td>${k + 1}</td><td>${esc(x.name)}</td><td class="num">${x.qty}</td><td class="num">${omr(x.amount)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">لا توجد مبيعات</td></tr>');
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

function renderItems() {
  const f = document.getElementById('itemCatFilter').value;
  const list = items.filter(i => !f || i.category_id == f);
  document.getElementById('itemTable').innerHTML = '<tr><th>الصنف</th><th>السعر</th><th>متوفر</th><th></th></tr>' +
    (list.map(i => `<tr><td>${esc(i.name)} ${i.active ? '' : '<span class="badge cancelled">مخفي</span>'}
      <div class="small muted">${esc(cats.find(c => c.id === i.category_id)?.name || 'بدون قسم')}</div></td>
      <td class="num">${omr(i.price)}</td>
      <td><input type="checkbox" style="width:auto" ${i.available ? 'checked' : ''} onchange="quickAvail(${i.id}, this.checked)"></td>
      <td><button class="btn sm" onclick="editItem(${i.id})">تعديل</button></td></tr>`).join('') || '<tr><td colspan="4" class="empty">لا توجد أصناف</td></tr>');
}

async function quickAvail(id, v) {
  const { error } = await sb.from('menu_items').update({ available: v }).eq('id', id);
  if (error) return toast(errMsg(error), 'error');
  items.find(i => i.id === id).available = v;
}

function openModal(html) { document.getElementById('modalBody').innerHTML = html; document.getElementById('modal').classList.remove('hidden'); }
function closeModal() { document.getElementById('modal').classList.add('hidden'); }

function editCategory(id) {
  const c = cats.find(x => x.id === id) || { name: '', sort_order: cats.length + 1, active: true };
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
  const { error } = id ? await sb.from('categories').update(row).eq('id', id) : await sb.from('categories').insert(row);
  if (error) return toast(errMsg(error), 'error');
  closeModal(); toast('تم الحفظ', 'success'); loadMenu();
}

async function deleteCategory(id) {
  if (!confirm('حذف القسم؟ أصنافه ستبقى في "أخرى".')) return;
  const { error } = await sb.from('categories').delete().eq('id', id);
  if (error) return toast(errMsg(error), 'error');
  closeModal(); loadMenu();
}

function editItem(id) {
  const i = items.find(x => x.id === id) || { name: '', description: '', price: '', image_url: '', category_id: +document.getElementById('itemCatFilter').value || cats[0]?.id, sort_order: 0, available: true, active: true };
  openModal(`<h2>${id ? 'تعديل صنف' : 'صنف جديد'}</h2>
    <label>الاسم</label><input id="iName" value="${esc(i.name)}">
    <label>القسم</label><select id="iCat"><option value="">بدون قسم</option>${cats.map(c => `<option value="${c.id}" ${c.id === i.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <div class="row"><div style="flex:1"><label>السعر (ر.ع.)</label><input id="iPrice" type="number" step="0.001" min="0" value="${i.price}" dir="ltr" placeholder="1.500"></div>
      <div style="flex:1"><label>الترتيب</label><input id="iSort" type="number" value="${i.sort_order}"></div></div>
    <label>الوصف</label><input id="iDesc" value="${esc(i.description || '')}">
    <label>رابط الصورة (اختياري)</label><input id="iImg" dir="ltr" value="${esc(i.image_url || '')}" placeholder="https://...">
    <label class="check" style="margin-top:12px"><input type="checkbox" id="iAvail" ${i.available ? 'checked' : ''}> متوفر الآن</label>
    <label class="check"><input type="checkbox" id="iActive" ${i.active ? 'checked' : ''}> ظاهر في المنيو</label>
    <div class="row" style="margin-top:16px"><button class="btn primary" onclick="saveItem(${id || 0})">حفظ</button>
    <button class="btn" onclick="closeModal()">إلغاء</button><span class="spacer"></span>
    ${id ? `<button class="btn danger" onclick="deleteItem(${id})">حذف</button>` : ''}</div>`);
}

async function saveItem(id) {
  const v = k => document.getElementById(k).value.trim();
  const row = { name: v('iName'), category_id: +v('iCat') || null, price: Number(v('iPrice')), sort_order: +v('iSort') || 0,
    description: v('iDesc') || null, image_url: v('iImg') || null,
    available: document.getElementById('iAvail').checked, active: document.getElementById('iActive').checked };
  if (!row.name) return toast('أدخل اسم الصنف', 'error');
  if (v('iPrice') === '' || !(row.price >= 0)) return toast('أدخل سعراً صحيحاً', 'error');
  const { error } = id ? await sb.from('menu_items').update(row).eq('id', id) : await sb.from('menu_items').insert(row);
  if (error) return toast(errMsg(error), 'error');
  closeModal(); toast('تم الحفظ', 'success'); loadMenu();
}

async function deleteItem(id) {
  if (!confirm('حذف الصنف نهائياً؟ (الطلبات السابقة تبقى في التقارير). يمكنك بدلاً من ذلك إخفاؤه.')) return;
  const { error } = await sb.from('menu_items').delete().eq('id', id);
  if (error) return toast(errMsg(error), 'error');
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
    card('🚗 اطلب من سيارتك', esc(settings.cafe_name), base + 'menu.html?type=car') +
    card('🥡 طلب سفري', esc(settings.cafe_name), base + 'menu.html?type=takeaway') +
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
  document.getElementById('staffTable').innerHTML = '<tr><th>الاسم</th><th>البريد</th><th>الدور</th><th>الحالة</th></tr>' +
    data.map(s => `<tr><td>${esc(s.full_name)}</td><td class="num small">${esc(s.email || '')}</td>
      <td><select style="width:auto" onchange="updateStaff('${s.user_id}', {role: this.value})" ${s.user_id === me.user_id ? 'disabled' : ''}>
        ${Object.entries(ROLE_LABELS).map(([k, v]) => `<option value="${k}" ${k === s.role ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
      <td>${s.user_id === me.user_id ? '<span class="badge paid">أنت</span>' :
        `<label class="check"><input type="checkbox" ${s.active ? 'checked' : ''} onchange="updateStaff('${s.user_id}', {active: this.checked})"> نشط</label>`}</td></tr>`).join('');
}

async function updateStaff(uid, patch) {
  const { error } = await sb.from('staff').update(patch).eq('user_id', uid);
  toast(error ? errMsg(error) : 'تم التحديث', error ? 'error' : 'success');
}

async function addStaff() {
  const email = document.getElementById('sEmail').value.trim(), name = document.getElementById('sName').value.trim();
  if (!email || !name) return toast('أدخل البريد والاسم', 'error');
  const { error } = await sb.rpc('admin_add_staff', { p_email: email, p_full_name: name, p_role: document.getElementById('sRole').value });
  if (error) return toast(errMsg(error), 'error');
  document.getElementById('sEmail').value = document.getElementById('sName').value = '';
  toast('تمت إضافة الموظف', 'success'); loadStaff();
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
