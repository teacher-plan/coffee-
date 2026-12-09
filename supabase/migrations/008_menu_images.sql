-- 008: رفع صور الأصناف من لوحة الإدارة (Supabase Storage)
-- حاوية عامة للقراءة (الزبائن يشاهدون الصور)، والرفع والتعديل والحذف للمدير فقط
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-images', 'menu-images', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "menu images read" on storage.objects;
drop policy if exists "menu images admin insert" on storage.objects;
drop policy if exists "menu images admin update" on storage.objects;
drop policy if exists "menu images admin delete" on storage.objects;

create policy "menu images read" on storage.objects for select
  using (bucket_id = 'menu-images');
create policy "menu images admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'menu-images' and public.is_admin());
create policy "menu images admin update" on storage.objects for update to authenticated
  using (bucket_id = 'menu-images' and public.is_admin())
  with check (bucket_id = 'menu-images' and public.is_admin());
create policy "menu images admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'menu-images' and public.is_admin());
