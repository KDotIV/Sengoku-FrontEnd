# Event feed destinations

> December 6 update: configurable delivery cooldowns are integrated using the existing Backend contract. See [cooldown behavior and deployment acceptance](feed-cooldown-integration.md).

The `/feeds` route is available from the main navigation. Signed-in users can search the catalogue, preview game-grouped upcoming events, subscribe, manage My Subscriptions, inspect delivery history, and unsubscribe. Start.gg linking is not required. Admins can manage shared definitions and major-calendar editions at `/feeds/admin`; see [administration](feed-administration.md).

## Discord: available

Discord is selected by default and incoming channel webhooks are the primary setup path. Subscription creation precedes connecting a destination, so an interrupted setup can be resumed from My Subscriptions. The webhook stays in transient form state and is cleared on submission or navigation. The frontend sends it only to Provider; it does not store it, log it, or call Discord directly.

OAuth is offered as a secondary option only when advertised by `/event-feeds/options`. The popup uses the current session and the frontend polls the subscription for a newer connected version for up to five minutes. Closure, cancellation, timeout, and ambiguous failures trigger a state refresh before another explicit attempt. Writes are never automatically replayed. Unsubscribe removes only the account's subscription.

Connected and delivery-enabled are separate states. History distinguishes confirmed sends from failed, pending, and unknown outcomes. The returned `cooldownHours` is the minimum interval between confirmed event digests for this subscription, not a promised delivery time. Zero means no extra cooldown; scheduling and retry delays still apply. Missing/null or invalid values show an unavailable-policy message instead of assuming five hours. Refresh status loads the current policy. Connection acknowledgements are separate.

## Planned destinations

The UI choices live in `src/app/components/feeds/feed-channels.ts`. They intentionally do not extend the backend's Discord-only provider DTO. Selecting a planned choice explains its intended behavior and shows disabled setup controls; it makes no subscription request and does not collect account or recipient credentials.

| Choice | Intended experience | Backend work needed before enabling |
| --- | --- | --- |
| Twitter / X | Send event updates to the user's connected account | Provider capability, account authorization/refresh/revoke, supported content format, delivery and failure contracts |
| Instagram | Send event updates to the user's connected account | Eligible account/authentication contract, supported publishing format and assets, authorization lifecycle, delivery and failure contracts |
| Email + Excel | Send a message with an `.xlsx` attachment containing event, game, date, entrant, and registration-link columns | Verified recipients, unsubscribe preferences, message/attachment generation, timezone and spreadsheet schema, delivery and failure contracts |

All new destinations need explicit subscription identity, concurrency, ownership, scheduling, and delivery-history semantics. Once those contracts exist, add typed clients and enable the corresponding controls from server capabilities. Do not silently fall back to Discord or accept a destination the backend cannot deliver to.

## Verification boundary

Unit tests cover planned-channel isolation and Discord recovery, including blocked popups and slow polling. Local browser coverage uses the real Provider/Dispatcher/database with captured Discord transport, and exercises the routed UI on desktop and mobile. Live Discord OAuth and external delivery need separate QA acceptance. See [local browser testing](local-browser-testing.md).
