# Photos go straight from the browser to Storage, under the Admin's own session

Product photos are up to 5 MB each, which is more than a server action accepts by default, and Inventory has no service-role key (ADR-0001 keeps the privileged key out of the app). So a server action only checks the Admin and asks Supabase Storage for a one-time signed upload address, using the Admin's own session; the browser sends the file to that address; a second action then records the photo. The bucket is public to read, and Storage's own policies (`public.is_admin()`, which looks the session's confirmed email up in `admins`) let only an approved Admin add, see or remove objects. The bucket also enforces the allowed types and the 5 MB limit, so a client that skips the form is refused too.

## Consequences

- This is the one place the browser talks to Supabase. The upload response carries the project's public (anon) key because Storage expects it on the request; it is public by design.
- A file uploaded but never recorded (the browser closed in between) stays in the bucket unreferenced. Removing a photo deletes its file first, then its row.
- Photo addresses are built from `SUPABASE_URL`, and `next.config.ts` allows that host for `next/image` at build time.
