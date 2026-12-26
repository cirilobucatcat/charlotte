# A real Stripe checkout, in test mode only

Charlotte is a concept shop that strangers explore on a public address, so checkout has to work end to end without ever taking money. We integrate Stripe for real but only with test-mode keys, over a pretend card form that always succeeds, because declined cards, refunds and confirmation from the payment provider are part of what the demo shows. The card fields are Stripe's own, embedded in Charlotte's checkout page, over Stripe's hosted page, so the design holds throughout while card details still go straight to Stripe and never reach our server.

## Consequences

- The app must refuse to run checkout with live Stripe keys.
- The page says it is a demo, shows the test card numbers and asks people not to enter real details.
- The server works out the total from current prices. An Order exists only once Stripe confirms the payment, and it keeps its own copy of names and prices.
- No emails are sent: a public demo would let anyone send mail to any address. The confirmation page takes their place.
