-- Sample Orders: made-up ones, so the Overview is never empty. They are a migration, like the
-- starting data, so `supabase db push` takes them to a hosted project. They have no payment in
-- Stripe, and the 30-day deletion skips them (is_sample). Every name, address, email and phone
-- number is invented: example.com addresses, and numbers beginning 0000 that cannot be dialled.
--
-- Written so that running it again adds nothing: the browser tests replay it after emptying the
-- tables.

-- Fixed dates would go stale, so a sample's dates follow today's date in the shop and its Order
-- stage as it is now: a finished one lies in the past, the rest are still to come. Stages are left
-- as the Admin set them. Mondays, when the shop is closed, are stepped over.
create or replace function public.refresh_sample_order_dates()
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.orders as o
  set
    date = d.day + case
      when extract(isodow from d.day) <> 1 then 0
      when o.stage = 'completed' then -1
      else 1
    end,
    created_at = case
      when o.stage = 'completed' then now() - make_interval(days => d.days_back + 3)
      else now() - d.placed_ago
    end
  from (
    select s.*,
      (now() at time zone 'Asia/Manila')::date
        + case when x.stage = 'completed' then -s.days_back else s.days_ahead end as day
    from (values
      -- id, how long ago it was placed, its date (days ahead while open, days back once completed)
      ('00000000-0000-4000-8000-000000000001'::uuid, interval '3 hours', 3, 2),
      ('00000000-0000-4000-8000-000000000002'::uuid, interval '1 day', 2, 3),
      ('00000000-0000-4000-8000-000000000003'::uuid, interval '3 days', 1, 4),
      ('00000000-0000-4000-8000-000000000004'::uuid, interval '9 days', 2, 5),
      ('00000000-0000-4000-8000-000000000005'::uuid, interval '5 days', 4, 2)
    ) as s(id, placed_ago, days_ahead, days_back)
    join public.orders as x on x.id = s.id and x.is_sample
  ) as d
  where o.id = d.id;
$$;
--> statement-breakpoint
revoke execute on function public.refresh_sample_order_dates() from public, anon, authenticated;
--> statement-breakpoint
with inserted as (
  insert into public.orders (id, token, stage, is_sample, customer_name, email, phone, fulfilment, address,
    date, window_start, subtotal_cents, delivery_fee_cents, total_cents)
  select v.id::uuid,
    -- Random, like every confirmation address: nothing in this file opens a sample's page.
    substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 43),
    v.stage::public.order_stage, true, v.customer_name, v.email, v.phone, v.fulfilment::public.fulfilment, v.address,
    current_date, v.window_start, v.subtotal, v.fee, v.subtotal + v.fee
  from (values
    ('00000000-0000-4000-8000-000000000001', 'new', 'Avery Sample', 'avery.sample@example.com', '0000 000 001',
      'delivery', '1 Example Street, Sample Town', 14, 6400, 800),
    ('00000000-0000-4000-8000-000000000002', 'preparing', 'Robin Placeholder', 'robin.placeholder@example.com', '0000 000 002',
      'collection', null, 10, 10800, 0),
    ('00000000-0000-4000-8000-000000000003', 'ready', 'Sam Example', 'sam.example@example.com', '0000 000 003',
      'collection', null, 12, 6200, 0),
    ('00000000-0000-4000-8000-000000000004', 'completed', 'Jamie Madeup', 'jamie.madeup@example.com', '0000 000 004',
      'delivery', '2 Placeholder Avenue, Sample Town', 16, 11400, 800),
    ('00000000-0000-4000-8000-000000000005', 'cancelled', 'Alex Fictional', 'alex.fictional@example.com', '0000 000 005',
      'collection', null, 10, 6800, 0)
  ) as v(id, stage, customer_name, email, phone, fulfilment, address, window_start, subtotal, fee)
  on conflict do nothing
  returning id
)
insert into public.order_lines (order_id, position, product_slug, product_name, size_label, size_detail, options,
  message, qty, unit_price_cents)
select i.id, v.position, v.slug, v.name, v.size_label, v.size_detail, v.options::jsonb, v.message, v.qty, v.price
from (values
  ('00000000-0000-4000-8000-000000000001', 0, 'strawberry-charlotte', 'Strawberry Charlotte', '8″', 'Serves 10–12',
    '[{"group":"Sponge","option":"Vanilla chiffon"}]', 'Happy birthday, Mia', 1, 6400),
  ('00000000-0000-4000-8000-000000000002', 0, 'midnight-chocolate', 'Midnight Chocolate', '6″', 'Serves 6–8',
    '[{"group":"Sponge","option":"Dark chocolate"}]', '', 1, 5200),
  ('00000000-0000-4000-8000-000000000002', 1, 'rose-pistachio-petits', 'Rose Pistachio Petits', 'Box of six',
    'Six petits gâteaux', '[]', '', 2, 2800),
  ('00000000-0000-4000-8000-000000000003', 0, 'lemon-lavender', 'Lemon Lavender', '8″', 'Serves 10–12',
    '[{"group":"Sponge","option":"Eggless vanilla"}]', '', 1, 6200),
  ('00000000-0000-4000-8000-000000000004', 0, 'strawberry-charlotte', 'Strawberry Charlotte', '10″', 'Serves 16–20',
    '[{"group":"Sponge","option":"Vanilla chiffon"}]', 'With love', 1, 8600),
  ('00000000-0000-4000-8000-000000000004', 1, 'rose-pistachio-petits', 'Rose Pistachio Petits', 'Box of six',
    'Six petits gâteaux', '[]', '', 1, 2800),
  ('00000000-0000-4000-8000-000000000005', 0, 'midnight-chocolate', 'Midnight Chocolate', '8″', 'Serves 10–12',
    '[{"group":"Sponge","option":"Dark chocolate"}]', '', 1, 6800)
) as v(order_id, position, slug, name, size_label, size_detail, options, message, qty, price)
join inserted as i on i.id = v.order_id::uuid;
--> statement-breakpoint
select public.refresh_sample_order_dates();
--> statement-breakpoint
-- Daily, just after the shop's midnight (19:05 UTC is 03:05 in Manila), beside the deletion job.
select cron.schedule('refresh-sample-orders', '5 19 * * *', 'select public.refresh_sample_order_dates()');
