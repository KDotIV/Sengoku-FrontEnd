# Feed and calendar administration

Open **Event Feeds → Admin: feeds & calendar**, or `/feeds/admin`. The link and editors require the session's `isAdmin` flag. Direct navigation by a regular or anonymous user makes no admin requests. Every write checks access again, and a server 401/403 removes privileged controls. An explicit session check is required after access is denied. Account changes discard protected drafts and cancel pending requests. Backend authorization remains authoritative.

The selected Event Feed page's delivery history has a separate admin-only display
requirement: show it last and do not request it for regular users. The existing
history endpoint is still owner-authorized in Backend `45034ae`; hiding the UI
does not add server-side role enforcement or cross-user admin access. See
[selected feed layout and backend authorization handoff](feed-selected-view.md).

## Shared feeds

Admins can create, edit, enable/disable, and delete catalogue definitions. Forms use games, regions, providers and schedules from options, with the backend's numeric limits. Daily schedules use UTC; other schedule modes omit irrelevant time fields. Discord remains the only supported provider. Feed updates send the definition's `expectedVersion`, independent of subscription versions.

Deletion requires an explicit confirmation and removes the shared feed and dependent subscriptions/deliveries. Remote Discord webhooks remain untouched. The backend can refuse deletion while delivery is in progress. There is no version parameter on the DELETE contract; the frontend does not invent one.

## Delivery cooldown

The editor uses the existing `cooldownHours` field independently of schedule mode. New drafts start at 5 hours. Whole numbers 0–168 are accepted; 0 disables the extra cooldown. Blank creation uses the server default of 5; blank editing preserves the saved value. Other field edits and schedule changes retain the loaded cooldown. The conflict comparison includes cooldown, and successful saves reload the effective value and version. See [the integration handoff](feed-cooldown-integration.md) for contract and deployment acceptance.

## Major-event calendar

An edition includes its name, circuit, announced games, start/end, optional registration window, attendance/location, optional parent Start.gg ID, and Active state. Dates require a valid ISO timestamp with an explicit UTC offset. In-person editions require state/province and country. Unknown optional dates remain null. Parent IDs and bracket IDs are different: once assigned, the parent Start.gg association cannot be removed or replaced. Clear Active and save to withdraw; there is no calendar DELETE API.

Calendar updates send `version`. Saves return only `{id}`, so the editor reloads the list and version before allowing another write. If that reload fails, it remembers the saved ID and resumes the read on an explicit reload, avoiding a duplicate create.

## Conflict and uncertain-outcome recovery

A 409 retains the draft, reloads the current record, and displays a field comparison. **Keep draft after review** accepts the current version for the next explicit save; **Use saved values** discards the draft. A newly assigned Start.gg parent ID is retained when rebasing a calendar draft. Failed reads keep writes blocked. A missing record cannot be updated.

Network failures, timeouts and 5xx responses also trigger a read rather than a write retry. For an uncertain create, inspect the refreshed list before explicitly deciding whether to create again. No frontend idempotency key or automatic replay is claimed. Drafts are in memory only and are discarded on navigation/account changes.

## Starter editions

The starter panel has nine editable drafts, researched November 27, 2026. Loading a draft makes no write; saving persists it. All start inactive. Annual series have separate dated editions rather than a recurrence rule. DreamHack cities are distinct records; unverified US stops are not invented.

| Edition | Published dates | Location | Evidence |
| --- | --- | --- | --- |
| Capcom Cup 12 / SFL World Championship 2025 weekend | March 11–15, 2026 | Tokyo, Japan | [Capcom report](https://www.capcom.co.jp/ir/news/pdf/260316b.pdf), [official schedule](https://sf.esports.capcom.com/capcomcup/cc12/en/) |
| Tekken World Tour 2025 Global Finals | January 29–February 1, 2026 | Malmö, Sweden | [Bandai Namco announcement](https://www.bandainamcoent.com/news/tekken-8-armor-king-and-a-new-fighter-coming-this-winter) |
| Combo Breaker 2026 | May 22–24, 2026 | Schaumburg, Illinois | [Organizer](https://combobreaker.org/news/), [lineup](https://www.start.gg/tournament/combo-breaker-2026/details) |
| CEO 2026 | August 14–16, 2026 | Orlando, Florida | [Organizer](https://ceogaming.org/ceo/) |
| Frosty Faustings XVIII 2026 | January 29–February 1, 2026 | Lombard, Illinois | [Organizer guide](https://frostyfaustings.com/ff2026/), [tournament listing](https://www.start.gg/tournament/frosty-faustings-xviii-2026/attendee/20226672) |
| DreamHack Birmingham 2026 | March 27–29, 2026 | Birmingham, United Kingdom | [Organizer announcement](https://dreamhack.com/birmingham/updates/2025/09/18/dreamhack-and-esl-one-two-giant-gaming-events-one-city-nothing-like-it/) |
| DreamHack Atlanta 2026 | May 15–17, 2026 | Atlanta, Georgia | [Organizer FAQ](https://dreamhack.com/atlanta/faq/), [lineup](https://dreamhack.com/atlanta/updates/event-guide-dreamhack-atlanta-2026/) |
| DreamHack Stockholm 2026 | November 27–29, 2026 | Stockholm, Sweden | [Official schedule](https://dreamhack.com/stockholm/schedule/) |
| Tekken World Tour 2026 Global Finals | January 14–17, 2027 | Singapore | [Official finals announcement](https://tekkenworldtour.com/finals) |

The Capcom entry covers the combined weekend; the Cup final was March 14 and SFL final March 15. Tekken's season labels are preserved even when the finals occur the following year. Sources and review notes are visible beside each draft.

**Date precision:** starter timestamps use local midnight through 23:59:59 as calendar-day boundaries, an explicit frontend convention rather than researched bracket times. Birmingham's start/end offsets differ across daylight saving time. No registration times or parent Start.gg IDs are inferred. Supported games are preselected only where a lineup was verified and the live options include the game. CEO, Birmingham and Stockholm deliberately require a game selection. This list is a starter dataset, not a complete or automatically maintained event schedule.

## Verification

Unit coverage includes role denial, account switching, draft retention, conflict comparisons, immutable associations, duplicate-submit protection, lost create responses, failed post-save reads, withdrawal, and date validation. The local Chrome admin workflow creates/edits/deletes a feed, induces real 409s with a concurrent API edit, creates and withdraws an edition, verifies the reloaded versions and locked parent ID, and checks mobile layout. It also registers a synthetic regular account and verifies that direct admin navigation is blocked and admin read/create/update/delete requests return 403. It uses the isolated backend/database and synthetic records only. See [local browser testing](local-browser-testing.md).

Validated November 27, 2026 using Node 24.22.3: production build, 110 Angular unit tests, browser-test type checking, and both local Chrome workflows passed. Desktop and mobile screenshots were reviewed. No backend source changes or QA writes were needed.
