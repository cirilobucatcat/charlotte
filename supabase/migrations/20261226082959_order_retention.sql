-- Custom SQL migration file, put your code below! --

-- Visitors' Orders are deleted after 30 days; made-up sample Orders stay. A checkout that was never
-- paid is not an Order, but it holds the same contact details, so it goes after 3 days (longer than
-- Stripe retries a webhook). pg_cron runs this inside the database, so there is no job to host and
-- no secret to set.
create or replace function public.delete_old_orders()
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.orders where not is_sample and created_at < now() - interval '30 days';
  delete from public.checkouts where created_at < now() - interval '3 days';
$$;
--> statement-breakpoint
revoke execute on function public.delete_old_orders() from public, anon, authenticated;
--> statement-breakpoint
create extension if not exists pg_cron with schema pg_catalog;
--> statement-breakpoint
-- 19:00 UTC is 03:00 in the shop. Scheduling under the same name again replaces the job.
select cron.schedule('delete-old-orders', '0 19 * * *', 'select public.delete_old_orders()');
