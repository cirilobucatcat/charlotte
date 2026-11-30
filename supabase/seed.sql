-- Local development and browser tests only. `supabase db reset` and the first `supabase start`
-- run this file; `supabase db push` (production, development) does not, so this address never
-- reaches a hosted project. Real Admins are added in the Supabase dashboard (see the README).
insert into admins (email) values ('admin@example.test') on conflict do nothing;
