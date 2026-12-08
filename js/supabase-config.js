// إعدادات الاتصال بقاعدة بيانات Supabase
// المفتاح العام (publishable) آمن للاستخدام في المتصفح؛ الحماية تكون عبر سياسات RLS.
// لا تضع هنا أبداً المفتاح السرّي (secret / service_role) ولا كلمة مرور قاعدة البيانات.
const SUPABASE_URL = 'https://ybkyfsojencqfcctvaib.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_u0SR7eZmgi19tQqE86PEIQ_Nj_VwmoB';

// يتطلب تحميل مكتبة supabase-js قبل هذا الملف:
// <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
