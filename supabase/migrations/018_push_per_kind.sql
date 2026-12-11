-- الجهاز الواحد له رابط إشعارات واحد (endpoint) للموقع كله، فإذا فُتحت لوحة المدير والكاشير
-- على نفس الجهاز كان اشتراك «الملخص اليومي» يحلّ محل اشتراك «الطلبات» فيتوقف الرنين.
-- الآن: صف لكل نوع اشتراك على نفس الجهاز.
alter table public.push_subscriptions drop constraint if exists push_subscriptions_pkey;
alter table public.push_subscriptions add primary key (endpoint, kind);
