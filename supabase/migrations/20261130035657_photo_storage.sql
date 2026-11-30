-- Product photos live in a public-read Storage bucket. The bucket itself enforces the types and the
-- size (5 MB), so a client that skips the form is refused as well (lib/photos.ts holds the same limits).
--
-- Only an Admin may write to it. Inventory asks Storage for a signed upload URL with the Admin's own
-- session (no service-role key anywhere), and Storage checks these policies against that session.
-- `admins` has Row Level Security and no policies, so the check runs in a security-definer function.

create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.admins a
    join auth.users u on lower(btrim(u.email)) = a.email
    where u.id = auth.uid() and u.email_confirmed_at is not null
  )
$$;
--> statement-breakpoint
revoke all on function public.is_admin() from public, anon;
--> statement-breakpoint
grant execute on function public.is_admin() to authenticated;
--> statement-breakpoint
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos', 'product-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
--> statement-breakpoint
create policy "Admins see product photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-photos' and public.is_admin());
--> statement-breakpoint
create policy "Admins add product photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-photos' and public.is_admin());
--> statement-breakpoint
create policy "Admins remove product photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-photos' and public.is_admin());
