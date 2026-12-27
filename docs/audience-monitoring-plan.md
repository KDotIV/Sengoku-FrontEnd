# BattleLedger audience monitoring plan

**December 27, 2026 review · Service-only MVP.** Backend and Junes verified
QA network monitoring on December 20. The private Azure workbook shows API
health and aggregate TV network counts. Junes removes addresses from its
separate Admin list after five minutes of inactivity. The owner excluded
Frontend changes from this MVP. There is no address panel, browser SDK,
heartbeat or playback telemetry in Angular.

**Next priorities** are to measure actual pool demand, validate shared
venue traffic and agree on a representative hosted capacity check. The
[TV_FGC release gates](mvp-priorities.md#p0--release-gates-for-tv_fgc)
remain open. Audience and per-channel viewer counts are unavailable.

## Release status

| Area | Recorded evidence | Follow-up |
| --- | --- | --- |
| Azure | Backend verified the [private health workbook](audience-monitoring-azure.md#operator-view), portal rendering and delivery of one Owner test email. | Persistent alerts and a backup recipient remain separate decisions. |
| Backend | The [QA network read](audience-monitoring-backend-handoff.md#admin-network-read) passed after PR #46. The earlier schedule status check covered a different route. | Preserve exact-origin, current Admin and no-store protections. Verify pool coverage independently. |
| Junes | [AUD-04](audience-monitoring-junes-handoff.md) enabled on one QA API instance. Aggregate collection and the live list have separate controls. | Recheck coverage across restarts and ingress changes. Network activation gives no evidence of pool reporting. |
| Frontend | Only the [synthetic browser query](audience-monitoring-azure.md#reproducible-synthetic-check) was exercised. | Keep AUD-05–09 outside this MVP. Any visitor telemetry needs a separate decision. |

For any approved rollout, first review shared database margin, then schedule
one host at a time outside live handoffs. Verify readiness, export coverage
and independent rollback before expanding. Keep quotas and connection
limits unchanged during measurement.

## What the numbers mean

| Operator question | Measurement and scope | Limitation |
| --- | --- | --- |
| How many network addresses reach Junes? | QA workbook reports active, today's peak, day and Monday-based week in [Eastern time](audience-monitoring-azure.md#network-counts). | Venue Wi-Fi can serve many browsers. Address changes, probes and the VIP picker affect totals. |
| How many visitors are here? | Proposed active browsers with an eligible visible page in the last 150 seconds, using the latest reported state | An estimate of participating browsers. One person may have several devices. |
| How many have TV_FGC open? | Proposed active browsers with a visible guide or pop-out, including standby, blocked and paused players | Selecting a game or loading an iframe does not establish playback. |
| Which games are being watched? | Proposed primary playing channel per active browser, grouped by game ID and live or replay | Provider-reported playback can include advertising. Muted playback counts. This cannot verify human attention or post-ad content. |
| How many reporting browsers are signed in? | P1 breakdown of signed-in, guest and unknown browser states | Distinct accounts across devices require a separate reviewed design. No account IDs in browser telemetry. |
| Can Azure sustain 600 viewers? | Independently known concurrency plus request latency, failures and database headroom during an approved representative run | Neither a browser estimate nor a PostgreSQL session count proves capacity. |

## Work tracker

Update this list in place. Check a task only after recording the revision,
environment, UTC interval, aggregate outcome and remaining gaps in its
linked handoff. Record test and deployed results separately.

### P0 — dashboard, privacy and capacity

- [x] **AUD-00 · Frontend and Junes** located available telemetry and recorded
  the [December 13 evidence](audience-monitoring-azure.md#baseline). Two
  independent paths were observed. Browser activity was unavailable.
- [x] **AUD-01 · Backend and operations** verified the [health panels](audience-monitoring-azure.md#operator-view),
  ten saved queries, historical counts, portal display and Owner test delivery.
  The test did not install ongoing alert rules.
- [ ] **AUD-02 · Owner and operations** retain the approved service-only
  boundaries and [data handling rules](audience-monitoring-backend-handoff.md#admin-network-read).
  Review access, retention, cost limits and rollback on scope changes.
  Before any browser trial, record notice and choice, storage, expiry,
  permitted fields, resource and region, access, budget and disable procedure.
- [ ] **AUD-03 · Junes, Backend and operations** use the completed
  [three-hour baseline](../../Sengoku-Backend/docs/aud-03-capacity.md) to
  verify cold starts, actual idle reopens, restart overlap and pool demand.
  Test shared venue demand separately from independent networks. Close
  [capacity](junes-request-limits-handoff.md#incident-evidence-and-ownership)
  only with a representative approved result and agreed stop conditions.
- [x] **AUD-04 · Junes and Backend** enabled [network counts](audience-monitoring-junes-handoff.md)
  and the separate [authorized QA read](../../Sengoku-Backend/docs/tv-fgc-operator-controls.md#december-20-qa-verification).
  Keep only aggregate counts in the private workbook. Verify coverage again
  after topology changes and preserve gaps across restarts.

### Deferred browser work — outside this MVP

The earlier P0 order below applies only if the owner reopens browser
measurement. It does not authorize visitor collection or UI work.

- [ ] **AUD-05 · Frontend** integrate the Application Insights browser SDK
  and anonymous `UserHeartbeat` reporter below, disabled by default. Start
  with a fake sink. Prove deduplication across tabs and pop-outs, route
  redaction, opt-out and no additional Provider or Junes requests.
- [ ] **AUD-06 · Frontend** connect real player state and test the
  [acceptance cases](#acceptance-cases) with synthetic players. Record
  live and replay separately. Keep player control independent of reporting.
- [ ] **AUD-07 · Operations and Frontend** follow the [successful synthetic check](audience-monitoring-azure.md#reproducible-synthetic-check)
  with known browser counts. Measure ingestion delay and cost, then run an
  approved small opt-in trial on the shared site. Verify disable and
  expiry before deciding whether to expand.

### P1 — signed-in and anonymous browsers, audience history

- [ ] **AUD-08 · Frontend, Backend and operations** distinguish signed-in,
  guest and unknown browsers using [existing session state](audience-monitoring-backend-handoff.md#p1--account-breakdown).
  Frontend owns aggregate trends and peak concurrency by channel. Use
  aligned snapshots, preserve gaps, and verify handovers, sign-out and peak
  calculations with known counts. Review retention, low-count suppression
  and cost first. Never sum snapshots to estimate unique visitors.

### P2 — optional administrator analytics

- [ ] **AUD-09 · Backend and Frontend** if operators need an in-app panel,
  agree on an [admin-only aggregate contract](audience-monitoring-backend-handoff.md#optional-admin-view)
  before building it. Keep the workbook as the initial operator experience.

## Proposed frontend design

This design and its acceptance cases are retained for future review only.

Use the existing [Angular shell](../src/app/app.component.ts) and
[route definitions](../src/app/app.routes.ts). After approval and opt-in,
one visible reporter per browser sends a small `UserHeartbeat` event to
the reviewed Application Insights destination. The following is a proposed
analytics schema, separate from both application APIs.

| Field | Allowed values for version 1 |
| --- | --- |
| `schema`, `environment` | `1` and `shared-site` for deployed measurements. Isolate synthetic runs. |
| `browserKey` | Random temporary first-party value shared across participating same-origin windows. Expire after 30 minutes idle, clear on withdrawal, never derive from an account, IP or fingerprint. |
| `route` | `home`, `finder`, `feeds`, `leagues`, `bracket`, `co-op`, `tv` or `other`. Use static route families only. |
| `surface` | `site`, `inline` or `popout` |
| `state` | `browsing`, `standby`, `starting`, `playing`, `paused`, `buffering`, `blocked`, `error` or `inactive` |
| `gameId`, `mode` | Only for `playing`. Enabled catalogue game ID and `live` or `replay` from the current valid guide. |

1. Use completed navigations and visibility changes. Exclude the fictional
   preview, account, authorization, registration and admin screens. Clear a
   previous visible state on entry to excluded screens. Never send a URL,
   query, fragment, route parameter, bracket watch ID or page title.
2. Elect one reporter across tabs and pop-outs. Share short-lived local
   state only. Prefer a visible playing window, then a visible TV window,
   then another eligible page. Break ties by latest interaction. Expire a
   closed window's claim. A hidden opener cannot cancel its visible pop-out.
   If coordination or consented storage is unavailable, skip reporting.
3. Send the first eligible state, then roughly every 60 seconds with a
   staggered phase. Coalesce rapid changes and report the latest state
   promptly on switch, pause, expiry or stop. Send `inactive` on the last
   visible exit when possible. Stop timers while hidden. On withdrawal
   stop collection immediately, drop pending data and let the last sample
   expire. Never rely on page-close delivery.
4. Read [official player state](../src/app/components/watch-guide/watch-guide-player.component.ts)
   continuously through existing callbacks. First play alone is insufficient.
   Count only current playback confirmed by the player and a valid guide.
   Clear playing on pause, buffering, blocked autoplay, expiry, standby,
   errors or teardown. Resume requires fresh eligibility. Never poll a player
   or call a service just to update analytics.
5. Use a strict allowlist for the entire outgoing envelope. Disable automatic
   URL, dependency, exception, identity and duplicate page tracking. Exclude
   email, account, provider and session IDs, cookies, tokens and free text.
   Keep IP masking enabled. Inspect actual payloads before release. Avoid
   persisting unsent events or retrying a backlog on reconnect.

## Acceptance cases

| Controlled scenario | Expected result after reporting settles |
| --- | --- |
| Three participating browsers on one public Wi-Fi address, one browsing, one standby, one playing | 3 active browsers, 2 TV browsers, 1 playing. One external address if the TV requests share that address and the test is isolated. |
| Two tabs, one guide, pop out, close original, then return | One browser and at most one playing channel throughout. No stale stop from the hidden window. |
| Switch from live to protected standby to same-owner live at the same guide version | Playing goes 1 → 0 → 1. No fallback, retune or additional reads caused by telemetry. |
| Muted replay, pause, blocked start, then successful resume | Count muted playback. Exclude pause and blocking. Restore only after player confirmation. |
| Crash, hidden window or dropped exit message | Contribution expires within 150 seconds of the last event timestamp. A delayed older event cannot replace a newer stop. |
| Opt-out, blocked SDK, offline, storage denied or analytics outage | Normal navigation and media continue. No extra API calls, credentials, persistent queue or failure loops. Mark unavailable coverage separately. |

Use `npm run test:unit` and `npm run test:e2e:watch-guide` for the future
implementation, compare browser request counts with reporting off and on,
and inspect outbound telemetry in isolation. An approved real check must
identify provider pre-roll separately from verified tournament motion.
Rollback disables the reporter independently of playback, clears local
reporting state and marks affected charts unavailable. Never change CORS,
quotas, session behavior or the [exclusive live rule](watch-guide-integration-handoff.md#exclusive-live-windows)
to keep a chart populated.
