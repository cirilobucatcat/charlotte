# Checkout is tested with a stand-in gateway on the server and real Stripe test mode in the browser

Order creation has to be right under things a browser test can't easily produce (the same payment confirmed nine times at once, a wrong amount, a live-mode payment), and CI cannot always have Stripe keys (forks, and before the owner adds them). So server code talks to Stripe through a two-method interface (`lib/payments/gateway.ts`), and `npm run test:db` runs checkout against the local database with a stand-in for it. The browser journeys use Stripe's own card fields against its test mode, with the keys as CI secrets, and confirm payment in the page, so they need no webhook. We chose this over a pretend payment path in the app (rejected by ADR-0005: it could be reachable in production) and over mocking Stripe.js in the browser, which would test our guess of Stripe rather than Stripe.

## Consequences

- Without keys the payment journeys are reported as skipped, never passed, and CI adds a warning. A green run without keys says nothing about paying by card.
- The stand-in exists only in the test file. The app has one gateway, Stripe's.
- The webhook is tested with signatures made by Stripe's library; delivery from Stripe itself is only checked by hand.
