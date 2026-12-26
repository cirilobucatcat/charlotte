# Checkout

A Customer takes their Bag to `/checkout`, pays with a Stripe **test** card and lands on the Order's confirmation page. No real money can move (ADR-0005).

## How it works

1. The Bag holds the date and Time window for the whole Order. `lib/schedule.ts` has the rules (2 to 60 days ahead, Tuesday to Sunday, two-hour windows from 10:00 to 18:00), used by the page and again by the server.
2. **Pay** calls a server action (`startCheckout`, `lib/orders/checkout.ts`). It prices the Bag from the database as it is now, never from anything the browser says. If a Product sold out, or a price is not the one the Customer saw, it stops there and shows what changed; so does a Message on a Product that no longer allows one. Otherwise it stores exactly what is being bought in a `checkouts` row and creates a PaymentIntent for that amount.
3. The browser confirms the payment with Stripe's embedded card fields (Payment Element). Card details never reach our server.
4. The server reads the PaymentIntent back from Stripe. Only a `succeeded`, test-mode payment of the right amount and currency (USD) turns the `checkouts` row into an Order, in one transaction: repeated or concurrent confirmations (and the webhook) make exactly one.
5. `/order/{token}` shows it. The token is 32 random bytes; the Order number opens nothing. The device that paid takes the bought lines out of its Bag.

A declined card stays on the page, keeps what was typed, and retries the same PaymentIntent. An abandoned checkout makes no Order. If a response is lost after paying, coming back to `/checkout` on the same device (or the next press of Pay) finds the earlier payment and shows its Order without charging again, webhook or not, even if nothing in the Bag can be bought any more.

## In Charlotte's admin

An Order goes New → Preparing → Ready → Completed; before Completed it can be Cancelled, after a confirmation. Every change is checked against the stage saved in the database.

Cancelling refunds the whole test payment. The database and Stripe cannot change together, so:

1. `orders.refund_requested_at` is saved first. While it is set and the Order is not Cancelled, it can only be Cancelled.
2. With the Order's row locked (a second cancel waits, then finds it done), Stripe is asked for the refunds it already has for the payment, and creates one only if they do not cover it.
3. What happens next depends on the refund's [status](https://docs.stripe.com/refunds). Only `succeeded` makes the Order Cancelled.

| Outcome | Order | The page says | Trying again |
| --- | --- | --- | --- |
| `succeeded` | Cancelled | it is Cancelled | |
| `pending` or `requires_action` | keeps its stage, locked to Cancel | the refund is still being processed; try again later | finds the same refund, never makes another |
| `failed` or `canceled` | keeps its stage, unlocked | the refund failed | makes a new refund |
| Stripe refuses to make one, or there are no keys | keeps its stage, unlocked | the payment could not be refunded | asks again |
| no answer (lost connection, server error) | keeps its stage, locked to Cancel | the refund could not be confirmed | finishes without a second refund |

Stripe holds a card refund as `pending` when the account balance does not cover it, and fails it if that lasts 45 days. Nothing here watches for that: an Admin presses Cancel again to find out.

A refund can also fail **after** reporting `succeeded` (rare; the bank returns the money to Stripe). The Order is already Cancelled by then and the shop does not listen for `refund.failed`, so this shows only in Stripe's dashboard. To try these: `4000 0000 0000 7726` refunds as `pending`, then succeeds; `4000 0000 0000 5126` succeeds, then fails.

No idempotency key of our own is sent with a refund: Stripe replays the first result kept under a key for 24 hours, errors included. The look-up in step 2 and Stripe's own limit (never more refunded than paid) are what prevent a second refund. A refund made in Stripe's dashboard does not change the Order here; cancel it in the admin too.

Sample Orders are made up, have no payment, and cancelling one never calls Stripe. A migration adds them and a daily job (`refresh-sample-orders`) keeps their dates current.

`orders` and `order_lines` keep their own copy of names, Size, Options, Message, prices and delivery fee. `orders.stage` starts at `new`; `orders.is_sample` marks made-up Orders, which have no payment in Stripe (`payment_intent_id` may be null only for them) and are never deleted.

## Decisions

- **Time zone:** `Asia/Manila` (`SHOP_TIME_ZONE` in `lib/schedule.ts`). "2 days ahead" counts from today's date there, whatever the Customer's or server's clock says. Change the constant if the shop is meant to be somewhere else, and the daily job's hour with it.
- **Testing** (ADR-0006): the server side is tested with a stand-in for Stripe (`npm run test:db`); the browser journeys use real Stripe test mode and are skipped without keys. `lib/payments/refund.test.ts` covers the refund's decisions with a stand-in for Stripe's refunds.

## Setting it up (the owner's steps)

1. **Stripe account.** Create a free account and open a sandbox (test mode). Copy its publishable key (`pk_test_…`) and secret key (`sk_test_…`). Cards must be enabled (they are by default). Never use live keys: checkout refuses them.
2. **Local:** put `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY` in `.env.local`.
3. **Vercel:** add the same two variables to Production and Preview, then redeploy.
4. **Webhook (recommended, makes the Order if the Customer closes the tab just after paying):** in Stripe, add an endpoint `https://<your site>/api/stripe/webhook` for the event `payment_intent.succeeded`, and set its signing secret (`whsec_…`) as `STRIPE_WEBHOOK_SECRET` in Vercel. Without the variable the address answers 404. Locally: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
5. **CI:** in GitHub, add the Actions secrets `STRIPE_TEST_SECRET_KEY` and `STRIPE_TEST_PUBLISHABLE_KEY`.
6. **Database:** `supabase db push --remote` to the hosted projects (without `--remote` it works on the local database). That creates the tables and schedules the daily job; no variable or secret is needed for it.
7. **Check the daily job:** in the Supabase dashboard, Integrations → Cron should list `delete-old-orders` (daily at 19:00 UTC, 03:00 in Manila) and `refresh-sample-orders` (19:05 UTC). It deletes visitors' Orders older than 30 days and unpaid checkouts older than 3 days.
8. **Try it** on the live site with `4242 4242 4242 4242`, any future date and any CVC, and see the payment in Stripe's test dashboard.
