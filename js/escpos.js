// طباعة مباشرة بضغطة واحدة على طابعة فواتير حرارية 80مم عبر تطبيق RawBT (أندرويد)
// الفاتورة تُرسم كصورة (فيظهر الخط العربي صحيحاً حتى لو لم تدعم الطابعة العربية)
// ثم تُحوَّل إلى أوامر ESC/POS وتُرسل إلى RawBT دون نافذة الطباعة.
const RECEIPT_W = 576;               // 80مم بدقة 203 نقطة/بوصة = 576 نقطة قابلة للطباعة
const RFONT = '"Tajawal", Tahoma, sans-serif';

function loadImg(src) {
  return new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
}

async function receiptCanvas(order, items, settings) {
  await document.fonts?.ready;
  const c = document.createElement('canvas'); c.width = RECEIPT_W; c.height = 4000;
  const x = c.getContext('2d'), P = 12, R = RECEIPT_W - P;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
  let y = 0;   // بلا هامش علوي: تبدأ الطباعة من أعلى الورقة مباشرة
  const font = (px, w = 700) => { x.font = `${w} ${px}px ${RFONT}`; };
  const center = (t, px, w) => { font(px, w); x.direction = 'rtl'; x.textAlign = 'center'; y += px * 1.25; x.fillText(t, RECEIPT_W / 2, y); y += px * 0.2; };
  const line = () => { y += 10; x.setLineDash([8, 6]); x.lineWidth = 2; x.beginPath(); x.moveTo(P, y); x.lineTo(R, y); x.stroke(); x.setLineDash([]); y += 8; };
  // نص عربي يلتف على عدة أسطر، يُكتب من اليمين، مع رقم على اليسار في أول سطر
  const row = (t, num, px = 26, w = 700, sub) => {
    font(px, w); x.direction = 'rtl'; x.textAlign = 'right';
    const numW = num ? (x.measureText(num).width + 24) : 0, maxW = R - P - numW;
    const words = String(t).split(/\s+/), lines = []; let cur = '';
    for (const wd of words) { const tr = cur ? cur + ' ' + wd : wd; if (x.measureText(tr).width > maxW && cur) { lines.push(cur); cur = wd; } else cur = tr; }
    if (cur) lines.push(cur);
    lines.forEach((ln, k) => {
      y += px * 1.3; x.direction = 'rtl'; x.textAlign = 'right'; x.fillText(ln, R, y);
      if (k === 0 && num) { x.direction = 'ltr'; x.textAlign = 'left'; x.fillText(num, P, y); }
    });
    if (sub) { font(px - 6, 500); x.direction = 'rtl'; x.textAlign = 'right'; y += (px - 6) * 1.3; x.fillText(sub, R, y); }
  };

  // رأس مضغوط: الشعار يساراً، ورقم الطلب ونوعه يميناً في أول سطر، حتى تبدأ المعلومة المهمة من أعلى الورقة
  const en = id => (typeof enNames !== 'undefined' && enNames[id]) || '';
  const logo = await loadImg('assets/img/logo.png');
  const LH = 128, top = y;
  if (logo) { const w = logo.width * LH / logo.height; x.filter = 'grayscale(1) contrast(1.4)'; x.drawImage(logo, P, y, w, LH); x.filter = 'none'; }
  font(64, 800); x.direction = 'ltr'; x.textAlign = 'right'; x.fillText('#' + order.order_no, R, y + 58);
  const typeAr = order.order_type === 'dine_in' ? 'طاولة ' + (order.table_label || '') : order.order_type === 'car' ? 'سيارة' : 'سفري';
  const typeEn = order.order_type === 'dine_in' ? 'Table ' + (order.table_label || '') : order.order_type === 'car' ? 'Car' : 'Takeaway';
  font(30, 800); x.direction = 'rtl'; x.textAlign = 'right'; x.fillText(typeAr, R, y + 96);
  font(24, 700); x.direction = 'ltr'; x.textAlign = 'right'; x.fillText(typeEn, R, y + 124);
  y = top + LH + 4;
  if (order.order_type === 'car') {
    row(carAr(order) || '', '', 26, 700);
    if (carEn(order) !== carAr(order)) { font(26, 800); x.direction = 'ltr'; x.textAlign = 'left'; y += 26 * 1.3; x.fillText(carEn(order), P, y); }
  }
  if (order.customer_name || order.customer_phone) {
    font(24, 700); y += 24 * 1.35;
    if (order.customer_phone) { x.direction = 'ltr'; x.textAlign = 'left'; x.fillText('Tel ' + latinDigits(order.customer_phone), P, y); }
    if (order.customer_name) { x.direction = 'rtl'; x.textAlign = 'right'; x.fillText(order.customer_name, R, y); }
  }
  font(22, 500); x.direction = 'ltr'; x.textAlign = 'left'; y += 22 * 1.35; x.fillText(fmtDateTimeEn(order.created_at), P, y);
  x.direction = 'rtl'; x.textAlign = 'right'; x.fillText(settings.cafe_name || '', R, y);
  line();
  // الأصناف بالإنجليزي، وتحتها الاسم العربي صغيراً
  items.forEach(i => {
    const nEn = en(i.item_id) && en(i.item_id) + (i.size_en ? ' - ' + i.size_en : ''), nAr = i.item_name || i.name;
    font(26, 800); x.direction = 'ltr'; x.textAlign = 'left'; y += 26 * 1.3;
    x.fillText(`${i.qty} × ${nEn || nAr}`, P, y);
    x.textAlign = 'right'; x.fillText(Number(i.line_total).toFixed(3), R, y);
    const sub = [nEn ? nAr : '', i.notes || ''].filter(Boolean).join(' — ');
    if (sub) { font(20, 500); x.direction = 'rtl'; x.textAlign = 'left'; y += 20 * 1.35; x.fillText(sub, P, y); }
  });
  line();
  const tot = (label, v, px, w) => { font(px, w); y += px * 1.3; x.direction = 'ltr'; x.textAlign = 'left'; x.fillText(label, P, y); x.textAlign = 'right'; x.fillText(v, R, y); };
  tot('Subtotal  المجموع', Number(order.subtotal ?? order.total).toFixed(3), 24, 500);
  if (Number(order.vat_amount) > 0) tot('VAT  الضريبة', Number(order.vat_amount).toFixed(3), 24, 500);
  tot('Total OMR  الإجمالي', Number(order.total).toFixed(3), 34, 800);
  const PAY_EN = { cash: 'Cash', card: 'Card', transfer: 'Transfer' };
  y += 10;
  center(order.payment_status === 'paid' ? `Paid ${PAY_EN[order.payment_method] || ''} — مدفوع ${PAY_LABELS[order.payment_method] || ''}` : 'Unpaid — غير مدفوع', 24);
  if (order.notes) { line(); row('ملاحظة: ' + order.notes, '', 22, 500); }
  if (settings.receipt_footer) { line(); center(settings.receipt_footer, 22, 500); }
  y += 20;

  // تصغير الفاتورة لعرض الطباعة المختار (80مم = 576، 80مم ضيق = 512، 58مم = 384 نقطة)
  const W = Number(localStorage.getItem('paperDots')) || RECEIPT_W, k = W / RECEIPT_W;
  const out = document.createElement('canvas'); out.width = W; out.height = Math.ceil(y * k);
  const o = out.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height);
  o.imageSmoothingQuality = 'high'; o.drawImage(c, 0, 0, RECEIPT_W, Math.ceil(y), 0, 0, W, out.height);
  return out;
}

// صورة → أوامر ESC/POS (صورة نقطية GS v 0 على دفعات، ثم تغذية وقصّ)
function canvasToEscPos(cv, drawer = false) {
  const { width: w, height: h } = cv, bpr = Math.ceil(w / 8);
  const px = cv.getContext('2d').getImageData(0, 0, w, h).data;
  const out = [0x1B, 0x40];                               // تهيئة الطابعة
  const back = Number(localStorage.getItem('topTrim') || 0);   // رفع بداية الفاتورة: سحب الورق للخلف (إن دعمته الطابعة)
  if (back > 0) out.push(0x1B, 0x65, back);
  if (drawer) out.push(...DRAWER_KICK);                   // فتح الدرج أول الفاتورة
  const BAND = 240;
  for (let y0 = 0; y0 < h; y0 += BAND) {
    const bh = Math.min(BAND, h - y0);
    out.push(0x1D, 0x76, 0x30, 0x00, bpr & 255, bpr >> 8, bh & 255, bh >> 8);
    for (let y = y0; y < y0 + bh; y++) for (let b = 0; b < bpr; b++) {
      let v = 0;
      for (let k = 0; k < 8; k++) {
        const xx = b * 8 + k; if (xx >= w) continue;
        const i = (y * w + xx) * 4, lum = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
        if (lum < 150) v |= 0x80 >> k;
      }
      out.push(v);
    }
  }
  out.push(0x1D, 0x56, 0x42, 0x00);                       // تغذية حتى موضع القصّ فقط ثم قصّ (بدون أسطر فارغة زائدة)
  return new Uint8Array(out);
}

function bytesToB64(u8) {
  let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

// إرسال إلى RawBT (إن لم يكن مثبتاً يفتح أندرويد صفحته في المتجر)
function sendToRawBT(bytes) {
  location.href = 'intent:base64,' + bytesToB64(bytes) + '#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;';
}

async function printReceiptDirect(order, items, settings, opts = {}) {
  sendToRawBT(canvasToEscPos(await receiptCanvas(order, items, settings), !!opts.drawer));
}

// نبضة فتح الدرج: ESC p بنبضة أطول (120مل‌ث) على الدبوس 2 ثم 5، ثم الأمر الفوري DLE DC4 احتياطاً
// (بعض الأدراج لا تفتح بالنبضة القصيرة 50مل‌ث، وبعض الطابعات تستجيب للأمر الفوري فقط)
const DRAWER_KICK = [0x1B, 0x70, 0x00, 0x3C, 0xFF, 0x1B, 0x70, 0x01, 0x3C, 0xFF, 0x10, 0x14, 0x01, 0x00, 0x02, 0x10, 0x14, 0x01, 0x01, 0x02];
function openCashDrawer() {
  // سطر فارغ في آخر الأمر حتى لا يتجاهل RawBT مهمة بلا محتوى
  sendToRawBT(new Uint8Array([0x1B, 0x40, ...DRAWER_KICK, 0x0A]));
}
