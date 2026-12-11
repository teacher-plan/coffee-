// نسخة من ترجمة بيانات السيارة في js/common.js (للإشعارات خارج التطبيق) — عدّلهما معاً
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

export { carEn };
