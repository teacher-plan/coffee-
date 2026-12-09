// أدوات مشتركة بين كل الصفحات
const STATUS_LABELS = { new: 'جديد', preparing: 'قيد التحضير', ready: 'جاهز', delivered: 'تم التسليم', cancelled: 'ملغي' };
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
    : order.order_type === 'car' ? 'سيارة ' + esc(order.car_plate) + (order.car_color ? ' — ' + esc(order.car_color) : '') : 'سفري';
  w.document.write(`<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>إيصال ${order.order_no}</title>
  <style>body{font-family:Tahoma,sans-serif;width:72mm;margin:0 auto;font-size:12px}h2,p{margin:4px 0;text-align:center}
  table{width:100%;border-collapse:collapse}td{padding:3px 0}td.l{text-align:left;direction:ltr}hr{border:0;border-top:1px dashed #000}
  .big{font-size:22px;font-weight:bold}</style></head><body>
  <p><img src="${new URL('assets/img/logo.png', location.href).href}" style="height:70px;filter:grayscale(1)"></p><h2>${esc(settings.cafe_name || '')}</h2>${settings.phone ? `<p>${esc(settings.phone)}</p>` : ''}${settings.instagram ? `<p>@${esc(settings.instagram)}</p>` : ''}
  <hr><p class="big">طلب #${order.order_no}</p><p>${where}</p><p>${fmtDateTime(order.created_at)}</p><hr>
  <table>${items.map(i => `<tr><td>${i.qty} × ${esc(i.item_name || i.name)}${i.notes ? `<br><small>${esc(i.notes)}</small>` : ''}</td><td class="l">${Number(i.line_total).toFixed(3)}</td></tr>`).join('')}</table><hr>
  <table><tr><td>المجموع</td><td class="l">${Number(order.subtotal).toFixed(3)}</td></tr>
  ${Number(order.vat_amount) > 0 ? `<tr><td>ضريبة القيمة المضافة</td><td class="l">${Number(order.vat_amount).toFixed(3)}</td></tr>` : ''}
  <tr><td><b>الإجمالي (ر.ع.)</b></td><td class="l"><b>${Number(order.total).toFixed(3)}</b></td></tr></table>
  <p>${order.payment_status === 'paid' ? 'مدفوع — ' + (PAY_LABELS[order.payment_method] || '') : 'غير مدفوع'}</p>
  ${order.notes ? `<hr><p>ملاحظة: ${esc(order.notes)}</p>` : ''}<hr><p>${esc(settings.receipt_footer || '')}</p>
  <script>window.onload=()=>{window.print();setTimeout(()=>window.close(),300)}<\/script></body></html>`);
  w.document.close();
}
