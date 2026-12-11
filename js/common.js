// أدوات مشتركة بين كل الصفحات
const STATUS_LABELS = { new: 'جديد', preparing: 'بانتظار الدفع', ready: 'بانتظار الدفع', delivered: 'منتهٍ', cancelled: 'ملغي' };
const TYPE_LABELS = { dine_in: 'طاولة', car: 'سيارة', takeaway: 'سفري' };
const PAY_LABELS = { cash: 'نقداً', card: 'بطاقة', transfer: 'تحويل' };
const ROLE_LABELS = { admin: 'مدير', accountant: 'محاسب', cashier: 'كاشير' };

// المبالغ بالريال العماني (3 خانات عشرية = بيسة)
function omr(n) { return Number(n || 0).toFixed(3) + ' ر.ع.'; }

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// تاريخ اليوم بتوقيت مسقط بصيغة YYYY-MM-DD
function muscatDate(d = new Date()) { return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' }); }
function addDays(iso, n) { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function fmtTime(ts) { return new Date(ts).toLocaleTimeString('ar-OM', { timeZone: 'Asia/Muscat', hour: '2-digit', minute: '2-digit' }); }
// تاريخ الفاتورة بالإنجليزية: 11/12/2026 9:18 PM
function fmtDateTimeEn(ts) { return new Date(ts).toLocaleString('en-GB', { timeZone: 'Asia/Muscat', day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).replace(',', '').toUpperCase(); }
function fmtDateTime(ts) { return new Date(ts).toLocaleString('ar-OM', { timeZone: 'Asia/Muscat', dateStyle: 'short', timeStyle: 'short' }); }
function minutesAgo(ts) { return Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 60000)); }

function toast(msg, type = '') {
  let box = document.getElementById('toast');
  if (!box) { box = document.createElement('div'); box.id = 'toast'; document.body.appendChild(box); }
  const el = document.createElement('div'); el.className = type; el.textContent = msg;
  box.appendChild(el); setTimeout(() => el.remove(), 3500);
}

// رسالة خطأ مفهومة من Supabase
function errMsg(e) { return (e && (e.message || e.error_description)) || 'حدث خطأ، حاول مرة أخرى'; }

// التحقق من تسجيل دخول الموظف ودوره، وإلا التحويل لصفحة الدخول
async function requireRole(roles) {
  const { data: { session } } = await sb.auth.getSession();
  const back = () => { location.href = 'login.html?next=' + encodeURIComponent(location.pathname.split('/').pop()); };
  if (!session) { back(); throw new Error('not signed in'); }
  const { data: staff } = await sb.from('staff').select('*').eq('user_id', session.user.id).maybeSingle();
  if (!staff || !staff.active || !roles.includes(staff.role)) {
    alert('ليس لديك صلاحية لهذه الصفحة');
    await sb.auth.signOut(); back(); throw new Error('forbidden');
  }
  return staff;
}

async function signOut() { await sb.auth.signOut(); location.href = 'login.html'; }

async function loadSettings() {
  const { data } = await sb.from('settings').select('*').eq('id', 1).maybeSingle();
  return data || { cafe_name: 'المقهى' };
}

// تنزيل ملف CSV يفتح في Excel مع دعم العربية
function downloadCSV(filename, rows) {
  const csv = rows.map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// طباعة إيصال حراري 80مم
function printReceipt(order, items, settings) {
  const w = window.open('', '_blank', 'width=380,height=640');
  if (!w) { toast('اسمح بالنوافذ المنبثقة للطباعة', 'error'); return; }
  const where = order.order_type === 'dine_in' ? 'طاولة ' + esc(order.table_label)
    : order.order_type === 'car' ? 'سيارة ' + esc(order.car_plate) + (order.car_color ? ' — ' + esc(order.car_color) : '')
      + `<br><span dir="ltr">Car: ${esc(carEn(order))}</span>` : 'سفري';
  w.document.write(`<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>إيصال ${order.order_no}</title>
  <style>@page{margin:0}body{font-family:Tahoma,sans-serif;width:72mm;margin:0 auto;padding:3mm 0;font-size:12px}h2,p{margin:4px 0;text-align:center}
  table{width:100%;border-collapse:collapse}td{padding:3px 0}td.l{text-align:left;direction:ltr}hr{border:0;border-top:1px dashed #000}
  .big{font-size:22px;font-weight:bold}</style></head><body>
  <p><img src="${new URL('assets/img/logo.png', location.href).href}" style="height:70px;filter:grayscale(1)"></p><h2>${esc(settings.cafe_name || '')}</h2>${settings.phone ? `<p>${esc(settings.phone)}</p>` : ''}${settings.instagram ? `<p>@${esc(settings.instagram)}</p>` : ''}
  <hr><p class="big">طلب #${order.order_no}</p><p>${where}</p>${order.customer_name || order.customer_phone ? `<p><b>${[esc(order.customer_name || ''), order.customer_phone ? '<span dir="ltr">' + esc(order.customer_phone) + '</span>' : ''].filter(Boolean).join(' — ')}</b></p>` : ''}<p dir="ltr">${fmtDateTimeEn(order.created_at)}</p><hr>
  <table>${items.map(i => `<tr><td>${i.qty} × ${esc(i.item_name || i.name)}${i.notes ? `<br><small>${esc(i.notes)}</small>` : ''}</td><td class="l">${Number(i.line_total).toFixed(3)}</td></tr>`).join('')}</table><hr>
  <table><tr><td>المجموع</td><td class="l">${Number(order.subtotal).toFixed(3)}</td></tr>
  ${Number(order.vat_amount) > 0 ? `<tr><td>ضريبة القيمة المضافة</td><td class="l">${Number(order.vat_amount).toFixed(3)}</td></tr>` : ''}
  <tr><td><b>الإجمالي (ر.ع.)</b></td><td class="l"><b>${Number(order.total).toFixed(3)}</b></td></tr></table>
  <p>${order.payment_status === 'paid' ? 'مدفوع — ' + (PAY_LABELS[order.payment_method] || '') : 'غير مدفوع'}</p>
  ${order.notes ? `<hr><p>ملاحظة: ${esc(order.notes)}</p>` : ''}<hr><p>${esc(settings.receipt_footer || '')}</p>
  <script>window.onload=()=>{window.print();setTimeout(()=>window.close(),300)}<\/script></body></html>`);
  w.document.close();
}

// ===== التطبيق (PWA): تسجيل عامل الخدمة + زر تثبيت اختياري =====
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
let installEvt = null;
function isStandalone() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function refreshInstallButtons() {
  const show = !isStandalone() && (installEvt || isIOS());
  document.querySelectorAll('.install-btn').forEach(b => b.classList.toggle('hidden', !show));
}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; refreshInstallButtons(); });
window.addEventListener('appinstalled', () => { installEvt = null; refreshInstallButtons(); toast('تم تثبيت التطبيق ✅ ستجده في شاشة التطبيقات', 'success'); });
document.addEventListener('DOMContentLoaded', refreshInstallButtons);
async function installApp() {
  if (installEvt) { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; refreshInstallButtons(); return; }
  if (isIOS()) {
    let m = document.getElementById('iosInstall');
    if (!m) {
      m = document.createElement('div'); m.id = 'iosInstall'; m.className = 'modal-bg';
      m.innerHTML = `<div class="modal" style="max-width:380px;text-align:center">
        <img src="assets/img/${document.querySelector('link[rel=manifest]')?.href.includes('staff') ? 'staff' : 'icon'}-180.png" alt="" style="width:84px;height:84px;border-radius:20px;margin:0 auto 10px;display:block">
        <h3>تثبيت التطبيق على الآيفون</h3>
        <ol style="text-align:right;line-height:2;padding-right:20px;margin:10px 0">
          <li>افتح الصفحة في متصفح <b>Safari</b></li>
          <li>اضغط زر المشاركة <b>⬆︎</b> أسفل الشاشة</li>
          <li>اختر <b>«إضافة إلى الشاشة الرئيسية»</b></li>
          <li>اضغط <b>«إضافة»</b> — تظهر أيقونة غراوس بين تطبيقاتك</li>
        </ol>
        <button class="btn primary" style="width:100%" onclick="this.closest('.modal-bg').remove()">فهمت</button></div>`;
      m.addEventListener('click', e => { if (e.target === m) m.remove(); });
      document.body.appendChild(m);
    }
  }
}

// ===== تغيير كلمة المرور للموظف الحالي =====
function changePassword() {
  const m = document.createElement('div'); m.className = 'modal-bg';
  m.innerHTML = `<div class="modal" style="max-width:400px">
    <h2>🔑 تغيير كلمة المرور</h2>
    <label for="np1">كلمة المرور الجديدة</label><input id="np1" type="password" dir="ltr" minlength="8" autocomplete="new-password">
    <label for="np2">أعد كتابتها</label><input id="np2" type="password" dir="ltr" autocomplete="new-password">
    <div class="small muted" style="margin-top:6px">8 أحرف على الأقل، ويفضّل خلط الأرقام والحروف</div>
    <div class="row" style="margin-top:16px"><button class="btn primary" id="npSave">حفظ</button><button class="btn" id="npCancel">إلغاء</button></div></div>`;
  document.body.appendChild(m);
  m.querySelector('#npCancel').onclick = () => m.remove();
  m.querySelector('#npSave').onclick = async () => {
    const a = m.querySelector('#np1').value, b = m.querySelector('#np2').value;
    if (a.length < 8) return toast('كلمة المرور قصيرة (8 أحرف على الأقل)', 'error');
    if (a !== b) return toast('كلمتا المرور غير متطابقتين', 'error');
    const { error } = await sb.auth.updateUser({ password: a });
    if (error) return toast(errMsg(error), 'error');
    m.remove(); toast('تم تغيير كلمة المرور ✅', 'success');
  };
}

// ---------- ترجمة بيانات السيارة إلى الإنجليزية تلقائياً (للموظف غير العربي) ----------
const CAR_WORDS = {
  // الألوان
  'أبيض': 'White', 'ابيض': 'White', 'بيضاء': 'White', 'بيضا': 'White', 'أسود': 'Black', 'اسود': 'Black', 'سوداء': 'Black', 'سودا': 'Black',
  'رمادي': 'Grey', 'رمادية': 'Grey', 'رصاصي': 'Grey', 'رصاصية': 'Grey', 'سلفر': 'Silver', 'فضي': 'Silver', 'فضية': 'Silver',
  'أحمر': 'Red', 'احمر': 'Red', 'حمراء': 'Red', 'حمرا': 'Red', 'أزرق': 'Blue', 'ازرق': 'Blue', 'زرقاء': 'Blue', 'زرقا': 'Blue',
  'أخضر': 'Green', 'اخضر': 'Green', 'خضراء': 'Green', 'خضرا': 'Green', 'أصفر': 'Yellow', 'اصفر': 'Yellow', 'صفراء': 'Yellow', 'صفرا': 'Yellow',
  'بني': 'Brown', 'بنية': 'Brown', 'ذهبي': 'Gold', 'ذهبية': 'Gold', 'برتقالي': 'Orange', 'برتقالية': 'Orange', 'بيج': 'Beige',
  'كحلي': 'Navy', 'كحلية': 'Navy', 'عنابي': 'Maroon', 'عنابية': 'Maroon', 'خمري': 'Burgundy', 'بنفسجي': 'Purple', 'وردي': 'Pink',
  'سماوي': 'Sky blue', 'زيتي': 'Olive', 'شمبني': 'Champagne', 'لؤلؤي': 'Pearl white', 'غامق': 'Dark', 'فاتح': 'Light',
  // الشركات والموديلات
  'تويوتا': 'Toyota', 'نيسان': 'Nissan', 'هوندا': 'Honda', 'هيونداي': 'Hyundai', 'هونداي': 'Hyundai', 'هيوندا': 'Hyundai', 'كيا': 'Kia',
  'لكزس': 'Lexus', 'لكسز': 'Lexus', 'مرسيدس': 'Mercedes', 'مرسيدس بنز': 'Mercedes', 'بنز': 'Mercedes', 'فورد': 'Ford',
  'شفروليه': 'Chevrolet', 'شيفروليه': 'Chevrolet', 'شفر': 'Chevrolet', 'شفرولية': 'Chevrolet', 'ميتسوبيشي': 'Mitsubishi', 'متسوبيشي': 'Mitsubishi',
  'مازدا': 'Mazda', 'سوزوكي': 'Suzuki', 'جيب': 'Jeep', 'أودي': 'Audi', 'اودي': 'Audi', 'بورش': 'Porsche', 'فولكس': 'Volkswagen',
  'جيلي': 'Geely', 'شانجان': 'Changan', 'هافال': 'Haval', 'شيري': 'Chery', 'تسلا': 'Tesla', 'إنفينيتي': 'Infiniti', 'انفينيتي': 'Infiniti',
  'جينيسيس': 'Genesis', 'جنسس': 'Genesis', 'دودج': 'Dodge', 'رام': 'RAM', 'كاديلاك': 'Cadillac', 'لاندروفر': 'Land Rover', 'رنج': 'Range Rover',
  'رينج': 'Range Rover', 'روفر': '', 'كامري': 'Camry', 'كورولا': 'Corolla', 'يارس': 'Yaris', 'برادو': 'Prado', 'لاندكروزر': 'Land Cruiser',
  'لاند': 'Land', 'كروزر': 'Cruiser', 'هايلكس': 'Hilux', 'هيلكس': 'Hilux', 'هايلوكس': 'Hilux', 'فورتشنر': 'Fortuner', 'راف': 'RAV4', 'أفالون': 'Avalon', 'افالون': 'Avalon',
  'افانزا': 'Avanza', 'إف': 'FJ', 'فيتارا': 'Vitara', 'سويفت': 'Swift', 'باترول': 'Patrol', 'صني': 'Sunny', 'التيما': 'Altima', 'ألتيما': 'Altima',
  'إكس': 'X-Trail', 'باثفايندر': 'Pathfinder', 'نافارا': 'Navara', 'أكورد': 'Accord', 'اكورد': 'Accord', 'سيفيك': 'Civic', 'سيتي': 'City',
  'النترا': 'Elantra', 'إلنترا': 'Elantra', 'سوناتا': 'Sonata', 'أكسنت': 'Accent', 'اكسنت': 'Accent', 'توسان': 'Tucson', 'سنتافي': 'Santa Fe',
  'كريتا': 'Creta', 'أزيرا': 'Azera', 'ازيرا': 'Azera', 'سبورتاج': 'Sportage', 'سورينتو': 'Sorento', 'سيراتو': 'Cerato', 'بيكانتو': 'Picanto',
  'تاهو': 'Tahoe', 'يوكن': 'Yukon', 'سييرا': 'Sierra', 'سلفرادو': 'Silverado', 'كابرس': 'Caprice', 'كمارو': 'Camaro', 'ماليبو': 'Malibu',
  'إكسبلورر': 'Explorer', 'اكسبلورر': 'Explorer', 'موستنج': 'Mustang', 'تشارجر': 'Charger', 'رانجلر': 'Wrangler', 'شيروكي': 'Cherokee',
  'باجيرو': 'Pajero', 'لانسر': 'Lancer', 'جي': 'G', 'إم': 'M', 'ام': 'M', 'بي': 'B', 'دبليو': 'W', 'سي': 'C',
  // أنواع وأوصاف
  'سيارة': 'Car', 'سياره': 'Car', 'بيك': 'Pickup', 'بيكب': 'Pickup', 'بكب': 'Pickup', 'اب': '', 'شاص': 'Pickup', 'ونيت': 'Pickup',
  'سيدان': 'Sedan', 'صالون': 'Sedan', 'فان': 'Van', 'باص': 'Bus', 'حافلة': 'Bus', 'تاكسي': 'Taxi', 'أجرة': 'Taxi', 'دفع': '4x4', 'رباعي': '',
  'صغيرة': 'Small', 'صغير': 'Small', 'كبيرة': 'Big', 'كبير': 'Big', 'قديمة': 'Old', 'قديم': 'Old', 'جديدة': 'New', 'جديد': 'New',
  'مع': 'with', 'و': 'and', 'لون': '', 'نوع': '', 'موديل': 'model', 'زجاج': 'Glass', 'مظلل': 'tinted', 'مظللة': 'tinted',
};
const AR_LATIN = { 'ا': 'A', 'أ': 'A', 'إ': 'E', 'آ': 'A', 'ب': 'B', 'ت': 'T', 'ث': 'TH', 'ج': 'J', 'ح': 'H', 'خ': 'KH', 'د': 'D', 'ذ': 'DH',
  'ر': 'R', 'ز': 'Z', 'س': 'S', 'ش': 'SH', 'ص': 'S', 'ض': 'D', 'ط': 'T', 'ظ': 'Z', 'ع': 'A', 'غ': 'GH', 'ف': 'F', 'ق': 'Q', 'ك': 'K',
  'ل': 'L', 'م': 'M', 'ن': 'N', 'ه': 'H', 'ة': 'A', 'و': 'W', 'ي': 'Y', 'ى': 'A', 'ء': '', 'ئ': 'E', 'ؤ': 'O' };
// حروف لوحات عُمان (الحرف العربي ومقابله الإنجليزي المكتوب على اللوحة)
const OM_PLATE = { 'أ': 'A', 'ا': 'A', 'ب': 'B', 'د': 'D', 'ه': 'H', 'هـ': 'H', 'ح': 'H', 'ج': 'J', 'ك': 'K', 'ل': 'L', 'م': 'M', 'ن': 'N',
  'ر': 'R', 'س': 'S', 'ص': 'S', 'ط': 'T', 'و': 'W', 'ي': 'Y', 'ع': 'E', 'ق': 'Q', 'ف': 'F', 'ت': 'T', 'ز': 'Z', 'خ': 'X', 'غ': 'G', 'ش': 'SH' };
const latinDigits = s => String(s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const hasArabic = s => /[؀-ۿ]/.test(s || '');
function translit(w) {
  const s = w.replace(/^ال(?=..)/, 'Al-').split('').map(c => AR_LATIN[c] ?? c).join('');
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}
function plateEn(p) {
  const s = latinDigits(p).trim();
  if (!hasArabic(s)) return s.toUpperCase();
  const nums = (s.match(/\d+/g) || []).join(' ');
  const letters = s.replace(/[\d\s\-–—_/.,]+/g, '').split('').map(c => OM_PLATE[c] ?? AR_LATIN[c] ?? c).join('');
  return [nums, letters.toUpperCase()].filter(Boolean).join(' ');
}
function carDescEn(d) {
  const s = latinDigits(d).trim();
  if (!hasArabic(s)) return s;
  const words = s.replace(/[،,]/g, ' ').split(/\s+/).filter(Boolean);
  const out = [], colors = [];
  const COLORS = new Set(['White', 'Black', 'Grey', 'Silver', 'Red', 'Blue', 'Green', 'Yellow', 'Brown', 'Gold', 'Orange', 'Beige', 'Navy',
    'Maroon', 'Burgundy', 'Purple', 'Pink', 'Sky blue', 'Olive', 'Champagne', 'Pearl white', 'Dark', 'Light']);
  for (let i = 0; i < words.length; i++) {
    const w = words[i], two = w + ' ' + (words[i + 1] || '');
    let en = CAR_WORDS[two];
    if (en !== undefined) i++;
    else { const b = w.replace(/^ال/, ''), alt = v => v.replace(/ه$/, 'ة').replace(/ا$/, 'اء');
      en = CAR_WORDS[w] ?? CAR_WORDS[b] ?? CAR_WORDS[alt(w)] ?? CAR_WORDS[alt(b)] ?? (hasArabic(w) ? translit(w) : w); }
    if (!en) continue;
    (COLORS.has(en) ? colors : out).push(en);
  }
  return [...colors, ...out].join(' ').replace(/\s+/g, ' ').trim();
}
// "لوحة 1234 أ ب — أبيض لاندكروزر" ← "1234 AB — White Land Cruiser"
function carEn(o) { return [o.car_plate && plateEn(o.car_plate), o.car_color && carDescEn(o.car_color)].filter(Boolean).join(' — '); }
function carAr(o) { return [o.car_plate, o.car_color].filter(Boolean).join(' — '); }
