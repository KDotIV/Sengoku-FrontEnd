# Selected Event Feed view and delivery-history access

Requested December 6, 2026. This is a frontend change using existing subscription,
preview and session contracts. Backend source was reviewed read-only at `45034ae`
(`45034ae4cdccaa7dbc0b67ef960e82fa1433fb98`). No backend services, configuration,
database permissions or API authorization were changed by this task. Frontend
implementation and its verification are tracked separately below.

## Selected-feed presentation

Selecting a feed opens a focused detail view using the available page width. Hide
the other feed cards and browse filters while it is selected, and provide a clear
back action to the feed list. This is a local display transition, not a subscription
or navigation side effect. The back action restores catalogue versus subscriptions
and the current search/game filters. Keyboard selection focuses the selected feed
heading; going back restores focus to its card (or the search input if unavailable).

The selected **Curated event feed** information and **Your Discord subscription**
controls sit beside one another on desktop, with responsive stacking on narrow
screens. Upcoming events follow those panels. **Delivery history** belongs last,
after the event preview, and is only rendered/requested for a session whose existing
`isAdmin` is true. Regular subscribers retain connection status, cooldown messaging,
webhook setup/recovery and unsubscribe behavior; hiding diagnostic history must not
disable their normal subscription actions.

Continue using `UserService.authenticatedGet` for credentialed reads and protected
helpers for existing CSRF-protected writes. Do not add role headers, derive an admin
role from a username, or build a separate account flow. A selected subscription
remains the current user's subscription; this change does not introduce an admin
browser for other users' delivery records.

No new summary DTO is assumed. In particular, `EventFeedSubscription` currently
contains connection/destination state, cooldown and next-run state, but no last-sent
or ambiguous-outcome summary. Those delivery-derived details remain in admin history;
do not fetch hidden history for regular users merely to recreate them elsewhere.
The connection caution still explains that a saved connection is not delivery proof.

## What `sengoku_admin` means in the existing client

The user-facing requirement maps to the existing server-derived `isAdmin` flag:

1. Backend `Models/User/UserData.cs` defines `UserType.Admin = 0`.
2. `AccountSessionStore.Find` checks `user_permissions` for the current account with
   `user_type = 0` on each authenticated request, returning `AccountIdentity.IsAdmin`.
3. `SessionAuthenticationHandler` adds the ASP.NET role claim `Admin` only when that
   database-backed value is true.
4. `GET /api/user/Session` returns `isAdmin` from `User.IsInRole("Admin")`.
5. Frontend `UserService.account()` exposes that session result and tracks role
   changes alongside account/player identity changes.

Backend authentication documentation refers to this privilege as `sengoku_admin`.
It is not a frontend username check or a literal role string supplied by the browser.
See the source [session handler](../../Sengoku-Backend/SengokuProvider.Library/Services/Users/SessionAuthenticationHandler.cs),
[session store](../../Sengoku-Backend/SengokuProvider.Library/Services/Users/AccountSessionStore.cs),
and [session controller](../../Sengoku-Backend/SengokuProvider.API/Controllers/AccountSessionController.cs).

## Verified backend gap: history is owner-authorized today

Existing route: **GET `/api/event-feeds/subscriptions/{subscriptionId}/deliveries`**.
It returns the current subscription owner's latest 50 delivery outcomes, ordered by
scheduled time descending. This is a cookie-authenticated read, with no CSRF request
required. The response shape remains `FeedDelivery[]`; no endpoint or DTO change is
assumed by the frontend.

Source evidence at the reviewed backend revision:

| Source | Observed authorization |
| --- | --- |
| [EventFeedsController.cs](../../Sengoku-Backend/SengokuProvider.API/Controllers/EventFeedsController.cs), lines 13 and 77–81 | Controller-level `[Authorize]`; `History` has no `[Authorize(Roles = "Admin")]`. It checks `GetSubscription(UserId, id)` and returns 404 when that current-user subscription is absent. |
| [EventFeedStore.cs](../../Sengoku-Backend/SengokuDispatcher.Library/Services/Feeds/EventFeedStore.cs), `GetSubscription` and `History` | Both filter the subscription by the session user's ID. History does not check admin permission and retains the latest-50 limit. |
| [event-feeds.md](../../Sengoku-Backend/docs/event-feeds.md), API/storage sections | Documents this as the current user's delivery history and requires ownership for subscription access. Admin-only feed definition/calendar operations are separately identified. |
| [ScheduleAndConnectionChecks.cs](../../Sengoku-Backend/tests/EventFeeds.Tests/ScheduleAndConnectionChecks.cs) | Existing tests exercise cross-owner history isolation; that does not establish admin-only history access. |

Consequently, a signed-in regular owner can currently call this endpoint directly.
The frontend restriction removes the history UI and network request for that user,
but **does not enforce admin-only access on the server**. Conversely, current admin
status does not grant access to a different user's subscription. Do not widen that
ownership boundary implicitly.

### Backend handoff request and acceptance

Backend follow-up is required to enforce admin-only history at the API boundary;
the frontend can enforce product visibility and request suppression only. Retain the current route,
DTO, ownership scope and newest-50 behavior; require the existing server-derived
Admin role before returning delivery data. The exact implementation belongs to
Backend. No new route, client role header, public permission flag or schema change
is proposed here.

Acceptance criteria for that backend change:

- Anonymous/revoked sessions receive 401.
- A signed-in non-admin receives 403 even for their own subscription. Client-supplied
  usernames, role headers or IDs cannot override the server-derived role.
- An admin reading their own subscription retains the existing 200 response and
  delivery ordering/limit. Unknown or foreign subscription IDs retain the existing
  not-found/ownership behavior; this task does not authorize cross-user diagnostics.
- Removing admin permission takes effect on the next request with the existing
  session; it does not require signing out/in. Missing permission rows never grant
  access.
- Normal subscriber catalogue, preview, subscription status, webhook connection,
  reconnect and unsubscribe access remains unchanged. Feed/calendar admin rules and
  CSRF protections on writes remain unchanged.
- Add HTTP authorization coverage and keep the current cross-owner history tests.
  Publish the resulting backend revision/deployment evidence in its handoff so the
  frontend can distinguish UI enforcement from completed API enforcement.

## Frontend acceptance boundary

The frontend checks should verify list → selection → back transitions, a focused
full-width detail page, side-by-side panels on desktop, stacked mobile panels,
readable long names and no page overflow. For history, verify it is last for admins,
absent with zero history requests for ordinary/anonymous users, and cleared with
requests cancelled on account/role/subscription changes. A denied history request
clears stale records and does not automatically retry. Explicit Refresh history
remains available while the current session still reports Admin; the server remains
authoritative. Existing `UserService` handles 401/session loss without a new account
flow.

Account-level cooldown, connection and protected-write behavior must remain covered
independently of history. Browser fixtures demonstrate layout/request suppression,
not the missing backend role enforcement. This source assessment made no live
history requests or backend mutations and claims no deployed authorization change.

## Implementation and verification record

The working-tree implementation separates history into
`FeedDeliveryHistoryComponent`, rendered after the preview. Both the parent view
and history component check the session role; the history component also checks
session readiness and the selected subscription's owning account context before
requests and responses. Identity/subscription changes and component destruction
discard records and cancel pending reads. Subscription controls no longer fetch
history, including during refresh/reconnect recovery.

The new detail grid uses the available width, with a slightly wider subscription
column on desktop and stacked panels below a 780px content-container width. Existing
planned destination states, guarded writes, cooldown copy and reconnect cautions
remain in the subscription flow.

| Check | Observed result | Scope |
| --- | --- | --- |
| Focused feed component tests | 50 passed | Parent selection, subscription controls and delivery history |
| `npm run test:unit` | 282 passed | Final full frontend unit suite, including the preceding standings work |
| `npm run build` | Passed; 475.26 kB initial, estimated transfer 121.59 kB | Production compilation, not deployment |
| Synthetic feed browser acceptance | 4 selected-view checks and 2 existing cooldown checks passed | Intercepted Provider responses only; no live subscription or delivery activity |
| Mobile capture rerun | 1 targeted selected-view check passed | Complete stacked-panel screenshots at 390px and 320px |
| `npx tsc -p e2e/tsconfig.json` | Passed | Browser-test type checking |

CSS budget warnings remain: feeds 2.96 kB and league details 2.63 kB exceed their
2 kB warning threshold but stay below the 4 kB error threshold; other pre-existing
component warnings remain. These warnings do not indicate a failed build.

Browser checks confirmed:

- At 1920×900 and 1366×900, curated-feed and subscription panels are top-aligned,
  beside one another, and both panels fit vertically inside the viewport.
- At 390px and 320px, panels stack without document overflow. Upcoming events
  precede the admin's 50-row history on every checked width.
- Catalogue/subscription cards and search controls disappear during selection;
  Back restores the original list, filters and keyboard focus. Planned destinations
  remain unavailable without accidentally creating a subscription.
- Ordinary users have no delivery-history UI and make zero history GETs, including
  after subscription status refresh. Session loss discards pending admin history;
  restoring a regular session cannot reveal or refetch those records.

The ignored [local review gallery](../tmp/feed-selected-review/index.html) contains
synthetic captures and `layout-evidence.json`. Logs are
`tmp/feed-selected-review/unit.log` and `build.log`. No production deployment or
live backend history authorization change is claimed. The earlier standings
acceptance record includes separate real QA reads; that evidence does not apply
to these synthetic feed layout checks.
