-- Job 78: run this in Supabase ONLY once the /api/academy/media route is live on the production site.
-- Before that, it stops every lesson video on the live site. Kept out of supabase/migrations for that reason.
-- After it: old public links stop working, and only the app's server can hand out links.
update storage.buckets set public = false where id = 'academy-lessons';

drop policy if exists "Academy lesson videos publicly readable" on storage.objects;
drop policy if exists "Admins can read academy lesson videos" on storage.objects;
create policy "Admins can read academy lesson videos"
on storage.objects for select
to authenticated
using (bucket_id = 'academy-lessons' and public.is_admin());
