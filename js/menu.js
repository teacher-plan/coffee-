// صفحة المنيو للزبائن: menu.html (يختار الزبون)  أو  menu.html?table=5  أو  menu.html?type=car
const params = new URLSearchParams(location.search);
// رابط واحد للجميع: إن لم يحدد الرابط نوع الطلب نسأل الزبون عند الدخول ونتذكر اختياره في هذه الزيارة
const savedMode = JSON.parse(sessionStorage.getItem('orderMode') || 'null');
const fromLink = !!(params.get('table') || params.get('type'));
const state = {
  settings: {}, categories: [], items: [],
  cart: JSON.parse(sessionStorage.getItem('cart') || '{}'), // { 'itemId' أو 'itemId:size': {qty, notes} }
  type: params.get('table') ? 'dine_in' : (params.get('type') || savedMode?.type || ''),
  table: params.get('table') || (!params.get('type') && savedMode?.table) || '',
};

function saveCart() { sessionStorage.setItem('cart', JSON.stringify(state.cart)); }
function itemById(id) { return state.items.find(i => i.id == id); }
// صور المشروبات المصممة بشعار غراوس: assets/img/menu/drinks/{id}.svg (قائمة أرقام أصناف المشروبات)
// الأكلات والسويتات تبقى بصورها من قاعدة البيانات حتى يصوّرها المقهى بنفسه
const DRINK_IMG_IDS = new Set([14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,32,33,34,36,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,80,81,82,83,84,85,90,91,92,93,94,106]);
const imgSrc = i => DRINK_IMG_IDS.has(i.id) ? `assets/img/menu/drinks/${i.id}.svg` : (i.image_url || 'assets/img/mark.png');
const imgFallback = `onerror="this.onerror=null;this.src='assets/img/mark.png';this.classList.add('mark')"`;
// الأحجام: مفتاح السلة «رقم الصنف» أو «رقم الصنف:رقم الحجم»
const hasSizes = it => Array.isArray(it?.sizes) && it.sizes.length > 0;
const keyOf = (id, s) => s == null ? String(id) : id + ':' + s;
const keyItem = k => itemById(String(k).split(':')[0]);
const keySize = k => { const p = String(k).split(':'); return p.length > 1 ? +p[1] : null; };
function linePrice(k) { const it = keyItem(k), s = keySize(k); return s != null && hasSizes(it) ? Number(it.sizes[s].price) : Number(it.price); }
function lineName(k) { const it = keyItem(k), s = keySize(k); return it.name + (s != null && hasSizes(it) ? ' - ' + it.sizes[s].name : ''); }
function itemQty(id) { return Object.entries(state.cart).filter(([k]) => keyItem(k)?.id == id).reduce((a, [, l]) => a + l.qty, 0); }
function priceHTML(i) {
  if (!hasSizes(i)) return `<span class="num">${omr(i.price)}</span>`;
  return i.sizes.map(z => `<span class="sz">${esc(z.name)} <span class="num">${Number(z.price).toFixed(3)}</span></span>`).join(' · ') + ' <span class="small">ر.ع.</span>';
}

async function init() {
  const [s, c, i] = await Promise.all([
    loadSettings(),
    sb.from('categories').select('*').eq('active', true).order('sort_order'),
    sb.from('menu_items').select('*').eq('active', true).order('sort_order'),
  ]);
  if (c.error || i.error) { document.getElementById('menuBox').innerHTML = '<div class="empty">تعذّر تحميل المنيو، تحقق من الاتصال</div>'; return; }
  state.settings = s; state.categories = c.data; state.items = i.data;
  // إزالة أصناف لم تعد موجودة من السلة
  for (const k of Object.keys(state.cart)) {
    const it = keyItem(k), s = keySize(k);
    if (!it || !it.available || hasSizes(it) !== (s != null) || (s != null && !it.sizes[s])) delete state.cart[k];
  }
  document.title = s.cafe_name + ' — المنيو';
  document.getElementById('cafeName').textContent = s.cafe_name;
  renderInfo(s); renderGreeting(); renderOpenState(s);
  document.getElementById('q').addEventListener('input', e => filterMenu(e.target.value));
  document.getElementById('closedMsg').classList.toggle('hidden', s.accepting_orders);
  renderWhere(); renderFeatured(); renderMenu(); renderCartBar();
  // نوع طلب معطّل (مثل رابط سفري قديم) → نسأل الزبون من جديد
  const enabled = { dine_in: s.dine_in_enabled, car: s.car_enabled, takeaway: s.takeaway_enabled };
  const badType = state.type && !enabled[state.type];
  if (badType) { state.type = ''; sessionStorage.removeItem('orderMode'); renderWhere(); }
  if ((badType || (!fromLink && !savedMode)) && s.accepting_orders) openModeChooser();
}

// ---------- اختيار طريقة الطلب (طاولة / سيارة / سفري) ----------
function modeOptions() {
  const s = state.settings;
  return [
    ['dine_in', '🪑', 'داخل المقهى', 'أطلب من طاولتي', s.dine_in_enabled],
    ['car', '🚗', 'من السيارة', 'نوصل طلبك لسيارتك', s.car_enabled],
    ['takeaway', '🥡', 'سفري', 'أستلمه من الكاشير', s.takeaway_enabled],
  ].filter(o => o[4]);
}
function openModeChooser() {
  if (params.get('table')) return; // طاولة محددة من رمز QR
  let m = document.getElementById('modeModal');
  if (!m) { m = document.createElement('div'); m.id = 'modeModal'; m.className = 'modal-bg'; document.body.appendChild(m); }
  m.innerHTML = `<div class="modal mode-modal">
    <img src="assets/img/mark.png" alt="" class="mode-mark">
    <h2>أهلاً بك في غراوس ☕</h2>
    <p class="muted" style="margin:0 0 14px">كيف تحب تطلب اليوم؟</p>
    <div class="mode-list">${modeOptions().map(o => `<button type="button" class="mode-opt ${state.type === o[0] ? 'active' : ''}" onclick="chooseMode('${o[0]}')">
      <span class="ic">${o[1]}</span><span><b>${o[2]}</b><small>${o[3]}</small></span></button>`).join('')}</div>
    <div id="modeTable" class="hidden" style="margin-top:12px">
      <label for="mTable">رقم الطاولة</label>
      <div class="row"><input id="mTable" inputmode="numeric" maxlength="10" value="${esc(state.table)}" placeholder="الرقم المكتوب على الطاولة" style="flex:1">
      <button class="btn primary" onclick="confirmTable()">تم</button></div>
    </div>
    <button type="button" class="mode-skip" onclick="closeModeChooser()">تصفّح المنيو أولاً</button>
  </div>`;
  m.onclick = e => { if (e.target === m) closeModeChooser(); };
  m.classList.remove('hidden');
}
function closeModeChooser() { document.getElementById('modeModal')?.classList.add('hidden'); }
function chooseMode(t) {
  if (t === 'dine_in') {
    document.querySelectorAll('.mode-opt').forEach(b => b.classList.toggle('active', b.getAttribute('onclick').includes(t)));
    document.getElementById('modeTable').classList.remove('hidden');
    document.getElementById('mTable').focus();
    return;
  }
  setMode(t, '');
}
function confirmTable() {
  const v = normPhone(document.getElementById('mTable').value) || document.getElementById('mTable').value.trim();
  if (!v) return toast('اكتب رقم الطاولة', 'error');
  setMode('dine_in', v);
}
function setMode(type, table) {
  state.type = type; state.table = table;
  sessionStorage.setItem('orderMode', JSON.stringify({ type, table }));
  closeModeChooser(); renderWhere();
  if (document.getElementById('typePick')) renderTypePick();
  toast(type === 'dine_in' ? '🪑 طاولة رقم ' + table + ' — اختر طلبك' : type === 'car' ? '🚗 اختر طلبك وسنوصله لسيارتك' : '🥡 اختر طلبك وتستلمه من الكاشير');
}

// معلومات المقهى: الشعار النصي، الموقع، ساعات العمل، إنستغرام
function renderInfo(s) {
  document.getElementById('tagline').textContent = s.tagline || '';
  const ig = (s.instagram || '').replace(/^@/, '');
  const chips = [
    s.address && `<span class="chip">📍 ${esc(s.address)}</span>`,
    s.opening_hours && `<span class="chip">🕓 ${esc(s.opening_hours)}</span>`,
    ig && `<a class="chip" href="https://instagram.com/${encodeURIComponent(ig)}" target="_blank" rel="noopener">📸 <span class="ltr">@${esc(ig)}</span></a>`,
  ].filter(Boolean);
  document.getElementById('infoRow').innerHTML = chips.join('');
  document.getElementById('footInfo').innerHTML = [esc(s.cafe_name), s.phone && `<span class="num">${esc(s.phone)}</span>`, ig && `<span class="ltr">@${esc(ig)}</span>`].filter(Boolean).join(' • ');
}

// شريط الأصناف المميزة (التي لها صور)
function renderFeatured() {
  const list = state.items.filter(i => i.image_url && i.available);
  document.getElementById('featBox').classList.toggle('hidden', !list.length);
  document.getElementById('featured').innerHTML = list.map(i => {
    const ctl = !state.settings.accepting_orders ? '' : qtyCtl(i);
    return `<div class="fcard"><img src="${esc(imgSrc(i))}" alt="${esc(i.name)}" loading="lazy" onclick="openItem(${i.id})">${ctl}
      <div class="b" onclick="openItem(${i.id})"><div class="n">${esc(i.name)}</div><div class="p">${priceHTML(i)}</div></div></div>`;
  }).join('');
}

function renderWhere() {
  const el = document.getElementById('whereLabel');
  const fixed = !!params.get('table');
  const label = state.type === 'dine_in' && state.table ? '🪑 طاولة رقم ' + esc(state.table)
    : state.type === 'car' ? '🚗 الطلب من السيارة' : state.type === 'takeaway' ? '🥡 سفري' : '';
  el.innerHTML = label ? label + (fixed ? '' : ' <span class="where-chg">تغيير</span>') : (state.settings.accepting_orders ? '🛎️ اختر طريقة الطلب' : '');
  el.classList.toggle('hidden', !el.innerHTML);
  el.onclick = fixed ? null : openModeChooser;
  el.style.cursor = fixed ? '' : 'pointer';
  document.getElementById('svcBox').classList.toggle('hidden', !(state.type === 'dine_in' && state.table));
}


function renderMenu() {
  const box = document.getElementById('menuBox');
  const groups = state.categories.map(c => ({ c, items: state.items.filter(i => i.category_id === c.id) })).filter(g => g.items.length);
  const other = state.items.filter(i => !state.categories.some(c => c.id === i.category_id));
  if (other.length) groups.push({ c: { id: 0, name: 'أخرى' }, items: other });
  if (!groups.length) { box.innerHTML = '<div class="empty">لا توجد أصناف في المنيو بعد</div>'; return; }
  document.getElementById('catTabs').innerHTML = groups.map((g, k) =>
    `<button class="${k === 0 ? 'active' : ''}" onclick="jumpTo(${g.c.id}, this)">${esc(g.c.name)}</button>`).join('');
  box.innerHTML = groups.map(g => `<section id="cat-${g.c.id}"><h2 class="section-title">${esc(g.c.name)}</h2>
    <div class="items">${g.items.map(itemHTML).join('')}</div></section>`).join('') + '<div class="noresults hidden" id="noResults">لم نجد هذا الصنف 🤔 جرّب كلمة أخرى</div>';
  setupScrollSpy();
}

// ---------- ترحيب حسب الوقت ----------
function muscatMinutes() {
  const [h, m] = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Muscat', hour12: false }).split(':').map(Number);
  return (h % 24) * 60 + m;
}
function renderGreeting() {
  const h = Math.floor(muscatMinutes() / 60);
  document.getElementById('greet').textContent = h >= 4 && h < 12 ? 'صباح الخير ☀️' : h < 17 && h >= 12 ? 'مساء النور 🌤' : 'مساء الخير 🌙';
}

// ---------- مفتوح الآن / مغلق (يُقرأ من نص ساعات العمل في الإعدادات) ----------
function parseHours(text) {
  const t = [...String(text || '').matchAll(/(\d{1,2})(?::(\d{2}))?\s*(ص|م|AM|PM|am|pm)/g)].map(m => {
    let h = +m[1] % 12; if (/م|PM|pm/.test(m[3])) h += 12;
    return { min: h * 60 + (+m[2] || 0), label: m[0] };
  });
  const periods = []; for (let k = 0; k + 1 < t.length; k += 2) periods.push([t[k], t[k + 1]]);
  return periods;
}
function renderOpenState(s) {
  const el = document.getElementById('openState'), periods = parseHours(s.opening_hours);
  if (!periods.length) return;
  const now = muscatMinutes();
  const inP = ([a, b]) => a.min <= b.min ? now >= a.min && now < b.min : now >= a.min || now < b.min;
  const cur = periods.find(inP);
  if (cur) { el.innerHTML = `<span class="open-state on"><i></i> مفتوح الآن · يغلق ${esc(cur[1].label)}</span>`; return; }
  const wait = p => (p[0].min - now + 1440) % 1440;
  const nextP = periods.slice().sort((x, y) => wait(x) - wait(y))[0];
  el.innerHTML = `<span class="open-state off"><i></i> مغلق الآن · نفتح ${esc(nextP[0].label)}</span>`;
}

// ---------- البحث ----------
function norm(t) { return String(t).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim(); }
function filterMenu(q) {
  const n = norm(q); let any = false;
  document.querySelectorAll('#menuBox section').forEach(sec => {
    let vis = 0;
    sec.querySelectorAll('.item').forEach(el => {
      const it = itemById(el.id.slice(5)); const ok = !n || norm(it.name + ' ' + (it.description || '')).includes(n);
      el.classList.toggle('hidden', !ok); if (ok) vis++;
    });
    sec.classList.toggle('hidden', !vis); if (vis) any = true;
  });
  document.getElementById('noResults').classList.toggle('hidden', any);
  document.getElementById('featBox').classList.toggle('hidden', !!n || !state.items.some(i => i.image_url && i.available));
  document.getElementById('catTabs').classList.toggle('hidden', !!n);
}

// ---------- شريط الأقسام يتبع التمرير ----------
let spyLock = 0;
function setupScrollSpy() {
  const tabs = [...document.querySelectorAll('#catTabs button')];
  const io = new IntersectionObserver(entries => {
    if (Date.now() < spyLock) return;
    entries.filter(e => e.isIntersecting).forEach(e => {
      const k = [...document.querySelectorAll('#menuBox section')].indexOf(e.target);
      if (k < 0 || !tabs[k]) return;
      tabs.forEach(b => b.classList.remove('active')); tabs[k].classList.add('active');
      const bar = document.getElementById('catTabs');
      bar.scrollTo({ left: tabs[k].offsetLeft - bar.clientWidth / 2 + tabs[k].clientWidth / 2, behavior: 'smooth' });
    });
  }, { rootMargin: '-120px 0px -70% 0px' });
  document.querySelectorAll('#menuBox section').forEach(sec => io.observe(sec));
}

// ---------- بطاقة تفاصيل الصنف ----------
let sheet = null;
function openItem(id) {
  const it = itemById(id); if (!it || !it.available || !state.settings.accepting_orders) return;
  const inCart = hasSizes(it) ? null : state.cart[id];
  sheet = { id, size: hasSizes(it) ? 0 : null, qty: inCart?.qty || 1, notes: inCart?.notes || '', editing: !!inCart };
  renderSheet(); document.getElementById('itemModal').classList.remove('hidden');
}
function closeItem() { document.getElementById('itemModal').classList.add('hidden'); }
function renderSheet() {
  const it = itemById(sheet.id), unit = linePrice(keyOf(sheet.id, sheet.size));
  document.getElementById('itemSheet').innerHTML = `
    <img class="sheet-img" src="${esc(imgSrc(it))}" alt="" ${imgFallback}>
    <h2>${esc(it.name)}</h2>${it.description ? `<p class="muted" style="margin:4px 0">${esc(it.description)}</p>` : ''}
    ${hasSizes(it) ? `<div class="size-pick" role="radiogroup" aria-label="الحجم">${it.sizes.map((z, k) => `<button type="button" role="radio" aria-checked="${k === sheet.size}" class="${k === sheet.size ? 'active' : ''}" onclick="sheetSize(${k})"><b>${esc(z.name)}</b><span class="num">${omr(z.price)}</span></button>`).join('')}</div>`
      : `<div class="price num" style="font-weight:800;color:var(--brand-2);font-size:1.1rem">${omr(it.price)}</div>`}
    <div class="qty"><button onclick="sheetQty(-1)" aria-label="إنقاص">−</button><span>${sheet.qty}</span><button class="add" onclick="sheetQty(1)" aria-label="زيادة">+</button></div>
    <input id="sheetNote" maxlength="150" placeholder="ملاحظة (مثال: سكر خفيف، بدون ثلج)" value="${esc(sheet.notes)}" oninput="sheet.notes=this.value">
    <button class="btn primary block" style="margin-top:14px;min-height:54px;border-radius:999px;font-size:1.05rem" onclick="sheetAdd()">
      ${sheet.editing ? 'تحديث السلة' : 'أضف إلى السلة'} · <span class="num">${omr(unit * sheet.qty)}</span></button>
    ${sheet.editing ? '<button class="btn block danger" style="margin-top:8px" onclick="sheetRemove()">إزالة من السلة</button>' : ''}`;
}
function sheetSize(k) { sheet.size = k; renderSheet(); }
function sheetQty(d) { sheet.qty = Math.max(1, Math.min(50, sheet.qty + d)); renderSheet(); }
function sheetAdd() {
  const k = keyOf(sheet.id, sheet.size), cur = state.cart[k];
  // صنف بأحجام: الإضافة تُجمع مع نفس الحجم الموجود في السلة
  state.cart[k] = sheet.size != null && cur ? { qty: Math.min(50, cur.qty + sheet.qty), notes: sheet.notes.trim() || cur.notes } : { qty: sheet.qty, notes: sheet.notes.trim() };
  refreshItem(sheet.id, true); closeItem();
}
function sheetRemove() { delete state.cart[sheet.id]; refreshItem(sheet.id, false); closeItem(); }
function refreshItem(id, added) {
  saveCart();
  const el = document.getElementById('item-' + id);
  if (el) el.outerHTML = itemHTML(itemById(id));
  if (itemById(id).image_url) renderFeatured();
  renderCartBar();
  if (added) { navigator.vibrate?.(12); const b = document.querySelector('#cartBar .btn'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
}

function itemHTML(i) {
  const img = `<img src="${esc(imgSrc(i))}" alt="" loading="lazy" ${imgFallback}>`;
  const ctl = !i.available ? '<span class="badge cancelled">نفد</span>'
    : !state.settings.accepting_orders ? ''
    : qtyCtl(i);
  return `<div class="item ${i.available ? '' : 'off'}" id="item-${i.id}"><div class="thumb" onclick="openItem(${i.id})">${img}</div>
    <div class="info" onclick="openItem(${i.id})"><div class="name">${esc(i.name)}</div>${i.description ? `<div class="desc">${esc(i.description)}</div>` : ''}
    <div class="price">${priceHTML(i)}</div></div>${ctl}</div>`;
}

// زر الكمية: صنف بأحجام يفتح بطاقة اختيار الحجم، وصنف عادي يُضاف مباشرة
function qtyCtl(i) {
  const q = itemQty(i.id);
  if (hasSizes(i)) return `<div class="qty">${q ? `<span>${q}</span>` : ''}<button class="add" onclick="openItem(${i.id})" aria-label="اختر الحجم">+</button></div>`;
  return q ? `<div class="qty"><button onclick="changeQty('${i.id}',-1)" aria-label="إنقاص">−</button><span>${q}</span><button class="add" onclick="changeQty('${i.id}',1)" aria-label="زيادة">+</button></div>`
    : `<div class="qty"><button class="add" onclick="changeQty('${i.id}',1)" aria-label="إضافة">+</button></div>`;
}

function jumpTo(id, btn) {
  spyLock = Date.now() + 900;
  document.querySelectorAll('#catTabs button').forEach(b => b.classList.remove('active')); btn.classList.add('active');
  const el = document.getElementById('cat-' + id);
  window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - document.querySelector(".cats").offsetHeight - 8, behavior: 'smooth' });
}

function changeQty(k, d) {
  k = String(k);
  const cur = state.cart[k] || { qty: 0, notes: '' };
  cur.qty = Math.min(50, cur.qty + d);
  if (cur.qty <= 0) delete state.cart[k]; else state.cart[k] = cur;
  refreshItem(keyItem(k).id, d > 0);
  if (!document.getElementById('cartModal').classList.contains('hidden')) renderCart();
}

function cartSum() {
  let count = 0, sub = 0;
  for (const [k, l] of Object.entries(state.cart)) { if (!keyItem(k)) continue; count += l.qty; sub += linePrice(k) * l.qty; }
  const vat = Math.round(sub * (state.settings.vat_percent || 0) * 10) / 1000; // تقريب لأقرب بيسة
  return { count, sub, vat, total: sub + vat };
}

function renderCartBar() {
  const { count, total } = cartSum();
  document.getElementById('cartBar').classList.toggle('hidden', count === 0);
  document.getElementById('cartCount').textContent = count;
  document.getElementById('cartTotal').textContent = omr(total);
}

function openCart() { setupCustomerFields(); renderCart(); document.getElementById('cartModal').classList.remove('hidden'); }
function closeCart() { document.getElementById('cartModal').classList.add('hidden'); }

function renderCart() {
  const lines = Object.entries(state.cart).map(([k, l]) => {
    return `<div class="cart-line"><div style="flex:1"><b>${esc(lineName(k))}</b><div class="muted small num">${omr(linePrice(k) * l.qty)}</div>
      <input placeholder="ملاحظة على الصنف (اختياري)" maxlength="150" value="${esc(l.notes)}" oninput="setNote('${k}', this.value)"></div>
      <div class="qty"><button onclick="changeQty('${k}',-1)">−</button><span>${l.qty}</span><button class="add" onclick="changeQty('${k}',1)">+</button></div></div>`;
  }).join('');
  document.getElementById('cartLines').innerHTML = lines || '<div class="empty">السلة فارغة</div>';
  const { sub, vat, total } = cartSum();
  document.getElementById('cartTotals').innerHTML =
    (vat > 0 ? `<div><span>المجموع</span><span class="num">${omr(sub)}</span></div><div><span>ضريبة القيمة المضافة ${state.settings.vat_percent}%</span><span class="num">${omr(vat)}</span></div>` : '') +
    `<div style="font-size:1.15rem"><b>الإجمالي</b><b class="num">${omr(total)}</b></div>`;
  renderTypePick();
  if (!Object.keys(state.cart).length) closeCart();
}

function setNote(id, v) { if (state.cart[id]) { state.cart[id].notes = v; saveCart(); } }

function renderTypePick() {
  const s = state.settings;
  // إذا جاء الزبون من QR طاولة، نوع الطلب ثابت
  const fixedTable = !!params.get('table');
  const opts = [
    ['dine_in', '🪑', 'طاولة', s.dine_in_enabled],
    ['car', '🚗', 'سيارة', s.car_enabled],
    ['takeaway', '🥡', 'سفري', s.takeaway_enabled],
  ].filter(o => o[3] && (!fixedTable || o[0] === 'dine_in'));
  if (!opts.some(o => o[0] === state.type)) state.type = opts[0]?.[0] || '';
  document.getElementById('typePick').innerHTML = opts.map(o =>
    `<button type="button" class="${state.type === o[0] ? 'active' : ''}" onclick="pickType('${o[0]}')"><span class="ic">${o[1]}</span>${o[2]}</button>`).join('');
  const f = document.getElementById('typeFields');
  const keep = id => document.getElementById(id)?.value || '';
  if (state.type === 'dine_in') {
    f.innerHTML = `<label for="tTable">رقم الطاولة</label><input id="tTable" inputmode="numeric" value="${esc(state.table || keep('tTable'))}" ${fixedTable ? 'readonly' : ''}>`;
  } else if (state.type === 'car') {
    const saved = JSON.parse(localStorage.getItem('car') || '{}');
    f.innerHTML = `<div class="row" style="align-items:flex-start"><div style="flex:1"><label for="tPlate">رقم اللوحة *</label><input id="tPlate" maxlength="30" value="${esc(keep('tPlate') || saved.plate || '')}"></div>
      <div style="flex:1"><label for="tColor">لون / نوع السيارة</label><input id="tColor" maxlength="30" value="${esc(keep('tColor') || saved.color || '')}" placeholder="مثال: أبيض لاندكروزر"></div></div>`;
  } else f.innerHTML = '';
  renderWhere();
}

function pickType(t) {
  state.type = t; renderTypePick();
  sessionStorage.setItem('orderMode', JSON.stringify({ type: t, table: state.table }));
}

// رقم الهاتف العُماني: 8 أرقام تبدأ بـ 9 أو 7 أو 2 (يقبل الأرقام العربية و +968)
function normPhone(v) {
  let d = String(v || '').replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');
  return d.replace(/^(00968|968)/, '');
}
function checkPhone(show) {
  const raw = document.getElementById('cPhone').value, p = normPhone(raw);
  const req = state.settings.require_phone !== false;
  const msg = !p ? (req ? 'رقم الهاتف مطلوب لإتمام الطلب' : '') : !/^[279]\d{7}$/.test(p) ? 'أدخل رقماً عُمانياً صحيحاً من 8 أرقام، مثل 9XXXXXXX' : '';
  if (show) {
    document.getElementById('phoneErr').textContent = msg;
    document.getElementById('phoneErr').classList.toggle('hidden', !msg);
    document.querySelector('.phone-box').classList.toggle('bad', !!msg);
  }
  return { ok: !msg, phone: p };
}
function setupCustomerFields() {
  const saved = JSON.parse(localStorage.getItem('customer') || '{}');
  const n = document.getElementById('cName'), ph = document.getElementById('cPhone');
  if (!n.value && saved.name) n.value = saved.name;
  if (!ph.value && saved.phone) ph.value = saved.phone;
  const req = state.settings.require_phone !== false;
  document.getElementById('phoneReq').classList.toggle('hidden', !req);
  if (!ph.dataset.bound) {
    ph.dataset.bound = 1;
    ph.addEventListener('input', () => { if (!document.getElementById('phoneErr').classList.contains('hidden')) checkPhone(true); });
    ph.addEventListener('blur', () => { if (ph.value) checkPhone(true); });
  }
}

async function sendOrder() {
  const btn = document.getElementById('sendBtn');
  const items = Object.entries(state.cart).map(([k, l]) => ({ item_id: keyItem(k).id, size: keySize(k), qty: l.qty, notes: l.notes || null }));
  if (!items.length) return toast('السلة فارغة', 'error');
  const ph = checkPhone(true);
  if (!ph.ok) { document.getElementById('cPhone').focus(); return toast(document.getElementById('phoneErr').textContent, 'error'); }
  const args = {
    p_order_type: state.type, p_items: items,
    p_customer_name: document.getElementById('cName').value,
    p_customer_phone: ph.phone,
    p_notes: document.getElementById('cNotes').value,
  };
  if (state.type === 'dine_in') {
    args.p_table_label = document.getElementById('tTable').value.trim();
    if (!args.p_table_label) return toast('أدخل رقم الطاولة', 'error');
  } else if (state.type === 'car') {
    args.p_car_plate = document.getElementById('tPlate').value.trim();
    args.p_car_color = document.getElementById('tColor').value.trim();
    if (!args.p_car_plate) return toast('أدخل رقم لوحة السيارة', 'error');
    localStorage.setItem('car', JSON.stringify({ plate: args.p_car_plate, color: args.p_car_color }));
  }
  btn.disabled = true; btn.textContent = 'جارٍ الإرسال…';
  const { data, error } = await sb.rpc('place_order', args);
  btn.disabled = false; btn.textContent = 'إرسال الطلب';
  if (error) return toast(errMsg(error), 'error');
  const o = data[0];
  localStorage.setItem('customer', JSON.stringify({ name: args.p_customer_name.trim(), phone: ph.phone }));
  state.cart = {}; saveCart();
  closeCart();
  showDone(o.order_no);
}

// تأكيد بسيط بعد الإرسال (لا يوجد تتبع للطلب)
function showDone(no) {
  document.getElementById('doneNo').textContent = '#' + no;
  document.getElementById('doneModal').classList.remove('hidden');
  navigator.vibrate?.([30, 60, 30]);
}

async function callService(type) {
  const { error } = await sb.rpc('call_service', { p_table_label: state.table, p_type: type });
  if (error) return toast(errMsg(error), 'error');
  toast(type === 'waiter' ? 'تم إرسال النداء، سيأتيك النادل قريباً' : 'تم طلب الحساب', 'success');
}

init();
