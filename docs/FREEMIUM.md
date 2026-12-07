# Freemium design

| | Free | Pro |
|---|---|---|
| Save items from any store | ✅ unlimited | ✅ unlimited |
| Sort, notes, stock alerts | ✅ | ✅ |
| Full-page list view | ✅ | ✅ |
| **Share the list as a web page** (anyone with the link) | ❌ | ✅ |

The product decision: building the list costs us almost nothing, and it gets people to use the extension every day. The share page is the moment of value (a birthday or a wedding), which makes it the natural place to charge.

## Rule #1: enforce in the database, not the extension

Anyone can edit an unpacked extension, so the `canShare` check in `lib/plan.js` only decides **which UI to show**. The real gate is in Postgres:

- `get_shared_cart(token)` returns `{"locked": true}` if the owner's `profiles.plan` isn't `'pro'` (see `supabase/003_freemium.sql`).
- `profiles` has **no** insert/update policy for users. Only the service-role key, used by the payment webhook, can set `plan = 'pro'`.

## Payment flow (Stripe)

```mermaid
sequenceDiagram
  participant U as User (extension)
  participant S as Stripe Checkout
  participant W as Supabase Edge Function<br/>stripe-webhook
  participant DB as Postgres
  U->>S: Upgrade ✨ (Payment Link + client_reference_id=user.id)
  S-->>U: pays
  S->>W: checkout.session.completed (signed)
  W->>W: verify Stripe signature
  W->>DB: UPDATE profiles SET plan='pro', stripe_customer_id=… (service role)
  U->>DB: getPlan() → 'pro' → sharing toggle unlocks
  S->>W: customer.subscription.deleted
  W->>DB: plan='free' → share link shows "locked"
```

## Turning it on: checklist

- [x] Client gating behind a flag (`FREEMIUM_ENABLED` in `lib/config.js`)
- [x] Upgrade hint in the popup, confirm-to-upgrade in the full-list page
- [x] `profiles` table + trigger + Pro-only `get_shared_cart` (`supabase/003_freemium.sql`)
- [x] Share page "locked" state
- [ ] **TODO(you):** create a Stripe account (test mode) and a Product "Shay-Li Pro" with a monthly price
- [ ] **TODO(you):** create a Payment Link. Pass the user id so the webhook knows who paid: `UPGRADE_URL + '?client_reference_id=' + session.user.id`
- [ ] **TODO(you):** write `supabase/functions/stripe-webhook/index.ts` (skeleton below), then deploy it with `supabase functions deploy stripe-webhook --no-verify-jwt`
- [ ] **TODO(you):** in Stripe → Developers → Webhooks, point `checkout.session.completed` and `customer.subscription.deleted` to the function URL
- [ ] Run `003_freemium.sql`, set `FREEMIUM_ENABLED = true`, and test the full flow with Stripe test card `4242 4242 4242 4242`
- [ ] Decide what existing users get, e.g. grandfather them in with `UPDATE profiles SET plan='pro'`

### Webhook skeleton (for you to finish)

```ts
// supabase/functions/stripe-webhook/index.ts
import Stripe from 'npm:stripe@17';
import { createClient } from 'npm:@supabase/supabase-js@2';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!);
const admin  = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

Deno.serve(async (req) => {
  const sig  = req.headers.get('stripe-signature')!;
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, sig, Deno.env.get('STRIPE_WEBHOOK_SECRET')!);
  } catch {
    return new Response('bad signature', { status: 400 });
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const s = event.data.object as Stripe.Checkout.Session;
      // TODO(you): update profiles where id = s.client_reference_id
      //            set plan = 'pro', stripe_customer_id = s.customer
      break;
    }
    case 'customer.subscription.deleted': {
      // TODO(you): set plan = 'free' where stripe_customer_id = subscription.customer
      break;
    }
  }
  return new Response('ok');
});
```

Secrets are set with `supabase secrets set STRIPE_SECRET_KEY=… STRIPE_WEBHOOK_SECRET=…` and **never** committed. `.gitignore` already excludes `.env` files.

## Ideas for later

- Pro could also include multiple lists (birthday / wedding / baby), custom share-page themes, and a "reserved by a friend" status.
- A yearly price.
- Free users could get **one** share that's valid for 7 days, as a trial.
