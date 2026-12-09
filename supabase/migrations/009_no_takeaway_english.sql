-- 009: إلغاء الطلب السفري (المقهى يكتفي بالطاولات والسيارات) + أسماء إنجليزية للأصناف لشاشة الكاشير
update public.settings set takeaway_enabled = false where id = 1;

alter table public.menu_items add column if not exists name_en text;

update public.menu_items m set name_en = v.en from (values
  ('وايت - دارك','White / Dark'), ('موكا حار','Hot Mocha'), ('لاتيه','Latte'), ('أمريكانو','Americano'),
  ('بستاشيو حار','Hot Pistachio'), ('هوت شوكلت','Hot Chocolate'), ('كابتشينو','Cappuccino'),
  ('سبانش لاتيه','Spanish Latte'), ('فلات وايت','Flat White'), ('كورتادو','Cortado'),
  ('إسبريسو دبل','Double Espresso'), ('إسبريسو سنجل','Single Espresso'), ('ديرتي إسبريسو','Dirty Espresso'),
  ('كريمة إسبريسو','Espresso Cream'), ('ماتشا أزرق','Blue Matcha'), ('ماتشا أخضر','Green Matcha'),
  ('موكا بارد','Iced Mocha'), ('غراوس سبانش لاتيه','GRAOS Spanish Latte'), ('لاتيه بارد','Iced Latte'),
  ('أيس سبانش لاتيه','Iced Spanish Latte'), ('أيس أمريكانو','Iced Americano'), ('أيس إسبريسو','Iced Espresso'),
  ('شاي كرك','Karak Tea'), ('شاي حليب','Milk Tea'), ('شاي مغربي','Moroccan Tea'), ('شاي أحمر','Black Tea'),
  ('أيس تي ليمون','Lemon Iced Tea'), ('أيس تي كركديه','Hibiscus Iced Tea'), ('أيس تي خوخ','Peach Iced Tea'),
  ('عصير غراوس','GRAOS Juice'), ('برتقال','Orange Juice'), ('ليمون نعناع','Lemon Mint'), ('أفوكادو','Avocado Juice'),
  ('فراولة','Strawberry Juice'), ('مانجو باشن فروت','Mango Passion Fruit'), ('مانجو','Mango Juice'),
  ('موهيتو خوخ','Peach Mojito'), ('موهيتو باشن فروت','Passion Fruit Mojito'), ('موهيتو فراولة','Strawberry Mojito'),
  ('موهيتو بلوبيري','Blueberry Mojito'), ('ميلك شيك فانيلا','Vanilla Milkshake'), ('ميلك شيك كراميل','Caramel Milkshake'),
  ('ميلك شيك فراولة','Strawberry Milkshake'), ('ميلك شيك مانجو','Mango Milkshake'),
  ('توست بيض سبيشل مع جبن حلومي','Special Egg Toast with Halloumi'), ('كرواسون شوكلت + فواكه','Chocolate Croissant + Fruit'),
  ('صينية غراوس','GRAOS Platter'), ('توست شكشوكة','Shakshuka Toast'), ('توست جبن بطاطس عمان','Cheese & Oman Chips Toast'),
  ('توست جبن بيض','Egg & Cheese Toast'), ('كرواسون روز بيف','Roast Beef Croissant'), ('كرواسون بيض وجبن','Egg & Cheese Croissant'),
  ('كرواسون جبن','Cheese Croissant'), ('فتة ورق عنب','Vine Leaves Fatteh'), ('محشي بصل','Stuffed Onions'),
  ('محشي ملفوف','Stuffed Cabbage'), ('محشي ورق عنب','Stuffed Vine Leaves'), ('فرنش توست','French Toast'),
  ('مولتن كيك','Molten Cake'), ('رافيلو','Raffaello'), ('كوكيز','Cookies'), ('كيكة كوكيز','Cookie Cake'),
  ('تشيز كيك بستاشيو','Pistachio Cheesecake'), ('تشيز كيك بلوبيري','Blueberry Cheesecake'),
  ('تشيز كيك فراولة','Strawberry Cheesecake'), ('سان سبيستيان','San Sebastian Cheesecake')
) as v(ar, en) where m.name = v.ar and m.name_en is null;
