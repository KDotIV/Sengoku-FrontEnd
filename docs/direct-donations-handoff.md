# Direct donations handoff for Sengoku-Backend

## Current navigation

Place the public Patreon link immediately after Co-Ops in the main navigation.
The banner pairs a stacked **TV FGC** stamp with **Support us on Patreon**.
It opens in a new tab. Directly below it, show **Direct donations** and
**Coming soon** as plain text. This release starts no checkout and makes no
payment requests.

## Proposed one-time Stripe donation

Implementation and rollout await owner approval and a published Backend
contract. The owner still needs to decide whether guests can donate, which
amounts and currencies to offer, and whether donations appear on an account.

- **Sengoku-Backend** owns checkout creation, amount and currency validation,
  donor identity, access to donation status and payment confirmation. Define
  how to recover from interrupted checkout and prevent duplicate donations.
  Keep payment credentials and verification on the server.
- **Frontend** replaces the banner only when the feature is available. Show
  the one-time amount and currency before checkout. Reuse existing session
  and CSRF handling for account actions. Show success only after Backend
  confirms payment. A browser return alone cannot establish payment.

## Acceptance checks

- **Current release** — On desktop and mobile, signed-out and signed-in
  visitors see Patreon followed by the banner. Keyboard users can focus and
  open Patreon. Its accessible name announces the new tab. The banner is
  readable by screen readers, takes no focus and has no click action.
- **Future checkout** — In a test environment, verify keyboard navigation,
  clear focus on return and accessible status messages. Confirm that a
  successful payment appears once even after a double click or reload.
- **Identity and cancellation** — Test the approved guest policy, sign-out
  and account switching. Another visitor cannot see or claim a donation.
  Cancel, go back or interrupt checkout and verify that returning does not
  restart payment or show unconfirmed success. A pending result stays
  unconfirmed until Backend resolves it.
