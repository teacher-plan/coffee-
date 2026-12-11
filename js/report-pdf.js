// تقرير إغلاق اليوم كملف PDF: شعار المحل، التاريخ، الملخص، وكشف كامل بكل الطلبات.
// الصفحات تُرسم على canvas (فيظهر الخط العربي صحيحاً) ثم تُجمع في ملف PDF بصفحات A4.
const PDF_W = 1240, PDF_H = 1754, PDF_M = 70;   // A4 بدقة 150 نقطة/بوصة

async function closeReportPdf(r) {
  // يوم العمل من 4 فجراً إلى 4 فجر اليوم التالي بتوقيت مسقط (UTC+4) = منتصف الليل UTC
  const from = r.day + 'T00:00:00Z', to = new Date(Date.parse(from) + 864e5).toISOString();
  const { data: orders, error } = await sb.from('orders')
    .select('order_no,created_at,order_type,table_label,car_plate,car_color,customer_name,customer_phone,status,payment_status,payment_method,total,order_items(id,item_name,qty,line_total)')
    .gte('created_at', from).lt('created_at', to).order('created_at');
  if (error) throw error;
  await document.fonts?.ready;
  const logo = await new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = 'assets/img/logo.png'; });

  const pages = []; let c, x, y;
  const F = '"Tajawal", Tahoma, sans-serif', R = PDF_W - PDF_M, L = PDF_M;
  const font = (px, w = 700) => { x.font = `${w} ${px}px ${F}`; };
  const txt = (t, px, xx, { w = 700, align = 'right', dir = 'rtl', color = '#3a281f' } = {}) => {
    font(px, w); x.fillStyle = color; x.direction = dir; x.textAlign = align; x.fillText(String(t ?? ''), xx, y);
  };
  const hr = (col = '#d9c9b8', lw = 2) => { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); x.moveTo(L, y); x.lineTo(R, y); x.stroke(); };
  const wrap = (t, px, maxW, w = 500) => {
    font(px, w); const out = []; let cur = '';
    for (const wd of String(t).split(/\s+/)) { const tr = cur ? cur + ' ' + wd : wd; if (x.measureText(tr).width > maxW && cur) { out.push(cur); cur = wd; } else cur = tr; }
    if (cur) out.push(cur); return out;
  };
  const newPage = () => {
    c = document.createElement('canvas'); c.width = PDF_W; c.height = PDF_H; x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, PDF_W, PDF_H); pages.push(c); y = PDF_M;
  };
  const money = v => Number(v || 0).toFixed(3) + ' OMR';
  const tEn = ts => new Date(ts).toLocaleTimeString('en-GB', { timeZone: 'Asia/Muscat', hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
  const dayAr = DAYS[new Date(r.day + 'T12:00:00Z').getUTCDay()];
  const dateEn = new Date(r.day + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' });

  // ---- الصفحة الأولى: الرأس والملخص ----
  newPage();
  if (logo) { const h = 150, w = logo.width * h / logo.height; x.drawImage(logo, L, y, w, h); }
  y += 52; txt('تقرير إغلاق اليوم', 50, R, { w: 800 });
  y += 44; txt('Daily closing report', 28, R, { w: 700, dir: 'ltr', color: '#a5603a' });
  y += 44; txt(dayAr, 30, R, { w: 800 }); font(30, 800); txt(r.day.split('-').reverse().join('/'), 30, R - x.measureText(dayAr + '  ').width, { w: 800, dir: 'ltr' });
  y += 36; txt(dateEn, 22, R, { w: 500, dir: 'ltr', color: '#8a7565' });
  y = PDF_M + 190; hr('#3a281f', 3);

  // بطاقات الملخص
  const boxes = [
    ['إجمالي المبيعات', 'Total sales', money(r.sales), true], ['عدد الطلبات', 'Orders', String(r.orders)],
    ['متوسط الطلب', 'Average', money(r.avg)], ['نقداً (في الدرج)', `Cash (${r.cash_n})`, money(r.cash), true],
    ['بطاقة', `Card (${r.card_n})`, money(r.card)], ['تحويل', `Transfer (${r.transfer_n})`, money(r.transfer)],
    ['لم يُسجَّل دفعها', `Unpaid (${r.unpaid_n})`, money(r.unpaid)], ['ملغاة', `Cancelled (${r.cancelled_n})`, money(r.cancelled)],
    ['طاولات / سيارات', 'Tables / Cars', `${r.dine_in_n} / ${r.car_n}`],
  ];
  const BW = (R - L - 2 * 24) / 3, BH = 130; y += 30;
  boxes.forEach((b, i) => {
    const col = i % 3, row = Math.floor(i / 3), bx = R - (col + 1) * BW - col * 24, by = y + row * (BH + 20);
    x.fillStyle = b[3] ? '#3a281f' : '#f4ece1'; x.beginPath(); x.roundRect(bx, by, BW, BH, 18); x.fill();
    const fg = b[3] ? '#fffaf3' : '#3a281f', sub = b[3] ? '#e9d6c3' : '#8a7565';
    const yy = y; y = by + 40; txt(b[0], 24, bx + BW - 22, { w: 700, color: fg });
    y = by + 70; txt(b[1], 18, bx + BW - 22, { w: 500, dir: 'ltr', align: 'right', color: sub });
    y = by + 112; txt(b[2], 36, bx + BW - 22, { w: 800, dir: 'ltr', align: 'right', color: fg }); y = yy;
  });
  y += 3 * (BH + 20) + 20;
  if (r.orders) {
    font(22, 500);
    const facts = [];
    if (r.first_at) facts.push(`أول طلب ${fmtTime(r.first_at)} — آخر طلب ${fmtTime(r.last_at)}`);
    if (r.busiest_h != null) facts.push(`أكثر وقت زحمة: ${hourLabel(r.busiest_h)} – ${hourLabel((r.busiest_h + 1) % 24)} (${nOrders(r.busiest_n)})`);
    if (r.top?.length) facts.push('الأكثر طلباً: ' + r.top.slice(0, 5).map(t => `${t.name} (${t.qty})`).join('، '));
    facts.forEach(f => wrap(f, 22, R - L).forEach(ln => { y += 34; txt(ln, 22, R, { w: 500 }); }));
    y += 20;
  }

  // ---- الكشف الكامل ----
  const cols = [ // [عربي، إنجليزي، العرض]
    ['#', '#', 70], ['الوقت', 'Time', 120], ['النوع', 'Type', 190], ['الأصناف', 'Items', 420], ['الدفع', 'Payment', 150], ['المبلغ', 'Amount', 150],
  ];
  const colX = []; { let cx = R; cols.forEach(cl => { colX.push(cx); cx -= cl[2]; }); }
  const head = () => {
    y += 16; x.fillStyle = '#3a281f'; x.fillRect(L, y, R - L, 64);
    cols.forEach((cl, k) => { const yy = y; y += 28; txt(cl[0], 21, colX[k] - 10, { w: 800, color: '#fffaf3' }); y += 26; txt(cl[1], 16, colX[k] - 10, { w: 500, dir: 'ltr', align: 'right', color: '#e9d6c3' }); y = yy; });
    y += 64;
  };
  y += 40; txt('الكشف الكامل', 32, R, { w: 800 }); txt('Full statement', 22, L, { w: 700, dir: 'ltr', align: 'left', color: '#a5603a' });
  head();
  const typeOf = o => o.order_type === 'dine_in' ? 'طاولة ' + (o.table_label || '') : o.order_type === 'car' ? 'سيارة ' + (o.car_plate || '') : 'سفري';
  const payOf = o => o.status === 'cancelled' ? 'ملغى' : o.payment_status === 'paid' ? (PAY_LABELS[o.payment_method] || 'مدفوع') : 'غير مدفوع';
  if (!orders.length) { y += 50; txt('لا توجد طلبات في هذا اليوم', 24, R, { w: 500, color: '#8a7565' }); }
  orders.forEach((o, n) => {
    const items = [...(o.order_items || [])].sort((a, b) => a.id - b.id).map(i => `${i.qty}× ${i.item_name}`);
    const lines = items.flatMap(t => wrap(t, 20, cols[3][2] - 20));
    const typeLines = wrap(typeOf(o) + (o.order_type === 'car' && o.car_color ? ' — ' + o.car_color : ''), 20, cols[2][2] - 20);
    const h = Math.max(lines.length, typeLines.length, o.customer_phone ? 2 : 1) * 30 + 22;
    if (y + h > PDF_H - PDF_M - 40) { newPage(); head(); }
    if (n % 2) { x.fillStyle = '#faf5ee'; x.fillRect(L, y, R - L, h); }
    const top = y, cancelled = o.status === 'cancelled', color = cancelled ? '#a0948a' : '#3a281f';
    y = top + 34;
    txt(o.order_no, 22, colX[0] - 10, { w: 800, color });
    txt(tEn(o.created_at), 20, colX[1] - 10, { w: 500, dir: 'ltr', color });
    typeLines.forEach((t, k) => { y = top + 34 + k * 30; txt(t, 20, colX[2] - 10, { w: 600, color }); });
    if (o.customer_phone && typeLines.length < 2) { y = top + 64; txt(latinDigits(o.customer_phone), 18, colX[2] - 10, { w: 500, color: '#8a7565' }); }
    lines.forEach((t, k) => { y = top + 34 + k * 30; txt(t, 20, colX[3] - 10, { w: 500, color }); });
    y = top + 34;
    txt(payOf(o), 20, colX[4] - 10, { w: 700, color: cancelled ? '#a0948a' : o.payment_status === 'paid' ? '#3f7a2e' : '#b3261e' });
    txt(Number(o.total).toFixed(3), 22, colX[5] - 10, { w: 800, color });
    if (cancelled) { x.strokeStyle = '#a0948a'; x.lineWidth = 2; x.beginPath(); x.moveTo(colX[5] - 10, y - 8); x.lineTo(colX[5] - 10 - x.measureText(Number(o.total).toFixed(3)).width, y - 8); x.stroke(); }
    y = top + h; hr('#eadccd', 1);
  });
  // المجموع أسفل الكشف
  if (y + 90 > PDF_H - PDF_M - 40) newPage();
  y += 50; txt('إجمالي المبيعات (بدون الملغاة)', 26, R, { w: 800 });
  txt(money(r.sales), 30, L, { w: 800, dir: 'ltr', align: 'left' });
  y += 14; hr('#3a281f', 3);

  // ترقيم الصفحات والتذييل
  const made = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Muscat', day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).replace(',', '');
  pages.forEach((pc, k) => {
    x = pc.getContext('2d'); y = PDF_H - 40;
    txt(settings.cafe_name || '', 18, R, { w: 500, color: '#8a7565' });
    txt(`Page ${k + 1} of ${pages.length}  |  ${r.day.split('-').reverse().join('/')}  |  printed ${made}`, 18, L, { w: 500, dir: 'ltr', align: 'left', color: '#8a7565' });
  });
  return pagesToPdf(pages);
}

// صفحات canvas ← ملف PDF (كل صفحة صورة JPEG على مقاس A4)
function pagesToPdf(pages) {
  const enc = new TextEncoder(), parts = [], offs = [];
  let len = 0; const put = p => { const b = typeof p === 'string' ? enc.encode(p) : p; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); body(); put('\nendobj\n'); };
  const W = 595.28, H = 841.89, n = pages.length, kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => put(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
  pages.forEach((pc, i) => {
    const p = 3 + i * 3, im = p + 1, ct = p + 2;
    const jpg = Uint8Array.from(atob(pc.toDataURL('image/jpeg', 0.9).split(',')[1]), ch => ch.charCodeAt(0));
    obj(p, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im${i} ${im} 0 R >> >> /Contents ${ct} 0 R >>`));
    obj(im, () => { put(`<< /Type /XObject /Subtype /Image /Width ${pc.width} /Height ${pc.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); put(jpg); put('\nendstream'); });
    const s = `q ${W} 0 0 ${H} 0 0 cm /Im${i} Do Q`;
    obj(ct, () => put(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`));
  });
  const xref = len, total = 3 + n * 3;
  put(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) put(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
  put(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

async function downloadCloseReportPdf(btn) {
  const r = closeRep; if (!r) return;
  const old = btn?.textContent; if (btn) { btn.disabled = true; btn.textContent = '⏳ جارٍ التجهيز…'; }
  try {
    const blob = await closeReportPdf(r), name = `تقرير-اليوم-${r.day}.pdf`;
    const file = new File([blob], name, { type: 'application/pdf' });
    // على الجوال: نافذة المشاركة (واتساب، حفظ في الملفات…)، وإلا تنزيل مباشر
    if (navigator.canShare?.({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
      await navigator.share({ files: [file], title: name }).catch(e => { if (e.name !== 'AbortError') throw e; });
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    toast('تم تجهيز ملف PDF ✅', 'success');
  } catch (e) { toast(errMsg(e), 'error'); }
  if (btn) { btn.disabled = false; btn.textContent = old; }
}
