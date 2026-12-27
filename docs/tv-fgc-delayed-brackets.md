# TV_FGC delayed brackets and schedule adjustments

**December 19, 2026 · Owner decisions for every game.** These are requirements
for Junes, Provider and Frontend. QA at the incident used Junes 020.
The [Junes operator controls](../../Sengoku-Junes/docs/operator-controls.md)
and Provider routes passed [local verification](#local-operator-verification-december-19)
before the [frontend admin screen](#local-admin-screen) was started.
The [connected admin browser check](#connected-admin-browser-check) also passed.
The [staged hosted release](#hosted-release-order) completed with a
[signed-in status check](#admin-activation-december-20-utc). No live
reservation was changed by this verification.

## Why SF6 stayed on standby

Clash Under The Sun 15, parent `980649`, registered [AzureSix](https://www.twitch.tv/AzureSix)
as Twitch feed `1448805`. Backend confirmed Tekken 8 bracket `1767956`
at 20:00 UTC and Street Fighter 6 bracket `1767955` at 22:00 UTC.
The [bracket catalog](../../Sengoku-Backend/docs/junes-bracket-catalog.md)
supplies scheduled times. It cannot tell the player which game is on air.

SF6 game `43868` held 22:00–23:00 UTC (5–6 PM Eastern), airing
`a3aa7fb8-be0b-b81c-ec08-88d5a0934311`, program
`5d823efd-841c-3d31-b5ac-30d30a61cca3`. The owner saw standby in both
Firefox windows and later reported Tekken 8 on AzureSix. At 22:42:21 UTC
Junes had one live original feed without a confirmed game, no accepted
miss, no claim and one distinct alternate candidate. The saved evidence
does not independently identify Tekken 8 or prove a backup played.

## Junes decides coverage

Keep the [existing missed-start rules](watch-guide-missed-start.md) for
an original that has never claimed this airing. A shared feed can be
online while the scheduled game is absent. Check all registered endpoints
for this airing on two distinct, complete polls within 180 seconds. The
second check must be at least five minutes after the scheduled start.
Use the existing polling budget. The browser never polls providers for proof.

| Evidence | Decision |
| --- | --- |
| Verified scheduled game on any original endpoint | Original wins immediately. End backup eligibility for this airing. |
| Confirmed offline or otherwise conclusively absent | Count under the existing provider-specific negative rules. |
| Different game on a Twitch stream without an assigned set | Require the same mapped other game on both fresh checks of the exact registered account and stream, with no stronger conflicting proof. |
| Different game on YouTube | Require direct game evidence for that feed or admin review. A title alone is insufficient. |
| Unknown category, changed identity, incomplete search, conflict, stale or failed check | No automatic fallback. Keep standby for review. |

A different game proves absence only for the scheduled game on that
endpoint. Never authorize it on another channel or displace another owner
from this observation. Existing breaks, commentary and temporary signal
loss after a claim stay protected.

After an authorized delay, preserve the scheduled title, IDs and bounds.
Prefer a verified distinct live tournament for the same game. Otherwise
use a committed timed replay at its source offset, or standby. Pin the
first live backup through breaks. Only a verified original can replace
it before the end. Continue checking the original. Its return must use
the same airing and `since`. A later program is a separate decision.

## Admin workflow through Provider

**Mark delayed** applies to one game and one unclaimed airing after
the same grace period. Display the source status and check time, original
slot, expected fallback and automatic return behavior. Collect a reason
and deliberate confirmation. An operator can resolve ambiguous game
coverage. They cannot select arbitrary media, suppress a verified original,
swap a pinned backup or affect another game on the shared account.
Junes rechecks current evidence, identity, versions, time and claim under
the game lock. Bind the review to the game, airing, program, exact UTC
bounds, control version, schedule revision and observed claim state.
If an original or live backup claims the slot during review, reject the
stale decision even when the schedule revision is unchanged.
This action preserves the end time. Reserve `editSlot` for narrowing
a future, unclaimed reservation. Once coverage starts, protect it from
both direct edits and schedule changes.

**Adjust schedule** is a separate workflow for a proposed overrun.
Never shift anything automatically. Support multiple channels and dates.

1. Preview without writes to the schedule. Show every affected game,
   program and date, old and new intervals, affected recordings, gaps
   and collisions. Display Eastern dates and unambiguous local times.
   Protect broadcasts already in progress. Block unresolved overlaps.
2. Require a separate confirmation of the listed changes. The operator
   contract binds an expiring preview to the actor, reviewed changes,
   exact UTC bounds, identities and revisions of all affected windows.
   Recheck every claim, clock and version at commit. Apply together or
   return a conflict and request a new preview. Never partially shift.
3. Publish matching guide boundaries and weekly listings. Widening or
   moving slots requires both viewers to support the Junes `corrections=2` contract.
   The [December 13 exception](tv-fgc-early-end-handoff.md) applied only
   to those airings. Fallback at unchanged times needs no schedule edit.

Provider owns current `sengoku_admin` authorization, CSRF and the human
audit trail. Use [UserService](../src/app/services/user.service.ts) for
authenticated reads and protected writes. Never expose private Junes
credentials or operator reasons in public guides. Clear protected drafts
on identity changes. Preserve exact timestamps and zero-valued versions.
After an uncertain write, reconcile the original request ID with status
and audit. Never automatically replay the command. A receipt alone cannot
prove that a player has switched.

## Before building the admin UI

**Passed locally on December 19.** An administrator must be able to complete
the workflow using Provider over HTTPS with the frontend stopped. Backend
owns the operator runbook and reproducible test environment. Junes owns
the command decisions, schedule and receipts. Use isolated fixtures and
the real Provider → Junes → PostgreSQL path. Record deployed availability
separately. A test with a replacement Junes transport cannot establish
that the two services work together.

### Direct admin walkthrough

Start with the [Backend operator runbook](../../Sengoku-Backend/docs/tv-fgc-operator-controls.md)
for the local services, dedicated test account and command examples. The
[local operator client](../../Sengoku-Backend/scripts/Invoke-LocalTvOperator.ps1)
handles sign-in, CSRF and logout per invocation. For a manual API client,
use the [Provider cookie workflow](../../Sengoku-Backend/postman/README.md#sessions-and-sequential-requests).
The local
[Provider controller](../../Sengoku-Backend/SengokuProvider.API/Controllers/JunesOperationsController.cs)
declares five operations. Verify each through both services before use.

| Provider request | Operator task |
| --- | --- |
| `GET /api/admin/junes/operations/status` | Read the latest state, revisions, eligible targets and protected reservations. |
| `POST /api/admin/junes/operations/commands` | Confirm a single `markDelayed` or `editSlot` decision. |
| `GET /api/admin/junes/operations/receipts/{requestId}` | Check your own decision after an uncertain response, even after a later command. Provider omits the global latest receipt from status. |
| `POST /api/admin/junes/operations/adjustments/preview` | Review all effects of the proposed plan without changing programming. |
| `POST /api/admin/junes/operations/adjustments/commit` | Confirm only the reviewed plan with a fresh request ID. Reject a changed or expired plan as a whole. |

1. Use a dedicated HTTPS client session against one Provider hostname with
   a cookie jar. Request `GET /api/user/Csrf`, send the returned request
   token in `X-CSRF-TOKEN` on `POST /api/user/Login`, then verify
   `GET /api/user/Session` returns `isAdmin: true`. Refresh the request
   token after sign-in and include the valid token on each POST, including preview. Keep
   credentials and session data out of saved examples and reports.
2. Read `GET /api/admin/junes/operations/status`. Select one synthetic
   current reservation with `canMarkDelayed` true. Review its title, game,
   time and claim. Copy the control version, game schedule revision,
   game ID and current airing and program IDs. Preserve the two UTC
   timestamps as strings, including fractional seconds.
3. After confirmation, send one `POST /api/admin/junes/operations/commands`
   using the [Mark delayed example](../../Sengoku-Junes/docs/operator-controls.md#mark-delayed)
   with fresh target values and a new request UUID. Send no replacement
   times or media URL. Save the request ID before submitting. The operator
   should never need an internal key, database access or a browser page.
4. Verify the receipt, fresh status and independently observed guide
   decision. Confirm the weekly owner and bounds survived, the backup is
   eligible, and the original automatically reclaims when verified.
   Recover the receipt by request ID even after a second admin acts.
   A missing receipt may mean the first request is still in flight.
   Treat a lost response as uncertain until reconciled. On a conflict
   reload the target and require another deliberate decision.
5. On a separate disposable schedule, narrow a future unclaimed slot.
   Verify an active slot rejects the same operation. Then preview an
   overrun across channels and Eastern dates. Supply 1–32 unique targets
   with UTC timestamps and versions from the same status read.
   Check that preview leaves playback and the schedule unchanged. Confirm
   the reviewed plan separately with the preview token, changes in returned
   order, version, new request UUID and private reason. Check the
   `adjustSchedule` receipt and compare every resulting interval.
   Verify a newly active owner invalidates the whole plan. A successful
   narrowing alone cannot establish this workflow.
6. End only the dedicated test session with `POST /api/user/Logout`.
   Confirm it loses access. Provider must reject anonymous, ordinary and
   revoked sessions, missing or mismatched CSRF, and client-supplied
   authority before any unauthorized operation reaches Junes.

### Evidence required for handoff

| Check | Evidence to record | Status |
| --- | --- | --- |
| Direct access | Runnable operator instructions and successful authenticated Provider → Junes calls with disposable data | Passed all five routes with the frontend stopped on fixtures 022 and 023. |
| Delay and recovery | One accepted change, conflict on an intervening claim, original reclaim, private receipt recovery after a later command | Provider verified delay and receipt recovery. Junes tested reclaim separately. |
| Schedule adjustments | Single-slot edit plus a separate preview and confirmed commit across channels and dates, expired or conflicting previews rejected with no partial writes | Passed, including protected, tampered, expired and stale requests. |
| Access boundaries | Denied requests have no downstream effects. Another operator cannot read the original receipt. No secrets in reports. | Backend reports passing two-admin, revoked session, CSRF and receipt ownership tests. Provider omits the global receipt. |

The owner approved frontend scaffolding after the complete local workflow
passed. Before applying corrections to real programming,
verify the public correction contract with both already-open viewers.
Keep hosted schedule changes out of the local rehearsal.

### Local operator verification, December 19

Backend reported a real local Provider sign-in with the synthetic admin,
fresh CSRF and a pinned HTTPS connection to the disposable Junes 022
fixture. Status returned eight games and control version zero.

| Action | Result |
| --- | --- |
| Mark `33945` delayed | Version 1, backup replay, same reservation and times, no repeated delay allowed. |
| Mark protected `43868` delayed | HTTP 409. |
| Shorten future `49783` by five minutes | Version 2. Stale edit rejected with HTTP 409. |
| Retrieve the first request by ID after version 2 | Original receipt returned to its administrator. No global receipt in Provider status. |

Junes separately reported a passing local suite across all eight games,
including fallback and original reclaim. Its private gateway tests used
synthetic polls and PostgreSQL to verify a manual delay, a live backup
and original reclaim. Provider's first walkthrough exercised backup replay.
Neither result proves live Firefox motion or hosted availability.

Backend and Junes confirmed the second stage using disposable fixture 023,
an authenticated Provider session and the real HTTPS connection. The
preview for Tekken 8 `49783` and Tōkon `107706` covered December 19 and 20
Eastern and returned four segments across live, replay and gap coverage.
A mixed move involving protected `43868`, an altered plan and a confirmation
after the two-minute expiry each returned 409 without changing any schedule.
One fresh preview and confirmation moved both reservations five minutes
later under a single `adjustSchedule` receipt at control version 1.
Both retained their identities and advanced one schedule revision each.
The other six games were unchanged. A stale commit returned 409 and the
same administrator recovered the original receipt. The disposable hosts
were used for the API walkthrough and the Junes fixture has since stopped.

## Local admin screen

Use the [local operator runbook](../../Sengoku-Backend/docs/tv-fgc-operator-controls.md)
for the isolated services and disposable administrator. With the development
`/api` proxy pointing to the isolated Provider, run `npm run dev:https` and
open [TV_FGC Admin](https://localhost:4200/admin/tv-fgc). The development
build accepts only loopback origins with the relative API proxy. An admin
can reach it from navigation or Account. Provider independently checks the
current administrator on every request.

- **Mark delayed** appears for eligible reservations. Review the program,
  channel, time and fallback behavior. Enter a private reason and confirm.
  The operator cannot specify another source or move the end.
- **Adjust schedule** uses signed whole-minute offsets. Shift both times
  equally to move a reservation. Add each affected channel and date to one
  plan, up to 32 reservations. A single future trim has a separate direct
  review. An active verified original can only extend its end. Server-side
  ownership and overlap checks remain authoritative.
- **Preview changes** lists the original and proposed times and every
  returned impact. Eastern labels include the zone. Exact UTC bounds and
  identifiers are available for review. The preview expires on the
  returned deadline. A private reason and separate confirmation submit
  the returned changes in order. After a conflict, review the fresh status,
  replace stale entries and request a new preview.
- **Find my receipt** reads a request UUID for the current administrator.
  A lost write response triggers a receipt read and status refresh. An
  unavailable receipt leaves editing blocked while the outcome is unknown.
  Retain the displayed request ID before leaving, then check the audit
  trail. Never assume a 404 authorizes a second submission.

The page calls Provider only. It uses `UserService` for the session and
the current valid antiforgery token on all POSTs including preview.
After obtaining the token, the page checks the current Provider session
against the administrator who reviewed the decision. This also covers
account changes from another tab. An account or role mismatch discards
the draft and prevents submission. Backend confirmed that the same token
is valid within an unchanged session. No private gateway keys, browser storage of decisions, automatic
write retries or Junes viewer traffic are needed. Status shows the
schedule observation time when provided. It has no direct per-source
verification timestamps. Do not treat that time as Twitch or YouTube proof.

The [synthetic browser checks](../e2e/vip/tv-admin.spec.ts) run with
`npm run test:e2e:vip` on port 4281. They intercept API calls. On December
19, all eight TV_FGC Admin cases and six existing VIP cases passed in
Chrome. They covered guest and member denial, revoked access, a lost
response, an unresolved receipt, a future trim, an expired preview and
a two-date conflict with a fresh confirmation. The schedule preview fit
both 1440px and 390px widths without horizontal page overflow. The
frontend unit suite passed 444 tests. The production build and browser
test type check also passed.

### Connected admin browser check

**Passed December 19 at 7:05 PM Eastern (December 20, 00:05 UTC).**
The [paired Chrome workflow](local-browser-testing.md#tv_fgc-admin-with-paired-local-services)
ran against the local Angular development build, Provider `b0c744e` with
PostgreSQL 18 and Junes fixture 023 with PostgreSQL 16. The browser used
the Angular sign-in form and two tabs in one synthetic Admin session.
All five operator routes used Provider over HTTPS. No API responses were
mocked in this run. Junes used a synthetic Worker heartbeat and test media.

| Check | Observed result |
| --- | --- |
| Access | Anonymous status returned 401. Sign-in exposed all eight channels. Session cookies were Secure and HttpOnly. All five operator POSTs included the CSRF header. |
| Preview at control v0 | Tekken 8 and Tōkon showed four affected segments across three Eastern dates, including live, replay and gap coverage. |
| Mark delayed in the first tab | Strive switched to backup replay at v1. The original reservation and all eight schedules stayed intact. Strive could no longer be delayed. Protected SF6 did not offer the action. |
| Confirm the old preview in the second tab | Provider returned 409. Both moves remained drafts and no schedule changed. The reason was preserved for the new review. |
| Preview again and confirm | At v2, both future reservations moved five minutes later with the same airing and program IDs. Each schedule advanced once. Six other schedules and all guide versions stayed unchanged. The preview fit 390px and 1440px widths. |
| Reload and sign out | Both decisions synchronized. The Admin retrieved the v1 and v2 receipts after a reload. Signing out hid the admin link and status returned 401 again. |

Junes independently read all eight local guides and weekly schedules at
00:06:09 UTC. Strive selected a timed backup replay and SF6 stayed protected
without a recording. Only Tekken 8 and Tōkon advanced from weekly revision
1 to 2. Each had one v2 correction matching the new start and end. Tekken's
next transition matched its new start. Tōkon was beyond the 24-hour guide
horizon, so its weekly listing and correction confirmed the future change.
The browser recorded the 409 and the two receipts. Backend's local logs
did not include per-request telemetry.

By 00:07 UTC the frontend server, Provider, Dispatcher, Junes API,
synthetic heartbeat and both disposable databases had stopped. Both
local readiness files were gone. Hosted controls remained disabled.

This first run verified the Admin UI and persisted schedule. A
[second run](#connected-two-viewer-check) kept both viewers open during the edit.

## Schedule corrections in open viewers

The main viewer and pop-out use the same anonymous
`GET /api/tv/channels/{gameId}/guide?missedStart=1&corrections=2`.
Junes confirmed the [023 contract](../../Sengoku-Junes/docs/operator-controls.md#frontend-playback)
and the sequence below. There is no new polling loop. Older APIs can omit
the correction array. That response cannot clear an outstanding edit or halt.

- Reconcile one game at a time. Keep airing ID, program ID, title and exact
  UTC bounds. Apply every change in an operator version together, including
  adjacent swaps. Gaps between versions are valid. Reject a broken chain,
  conflicting duplicate, clock rollback or unexplained overlap and wait
  for a fresh guide.
- Retain each chain until the greatest original, intermediate or final end.
  Restore it across reloads and hidden windows. Reproject stale weekly
  listings without changing the original snapshot. Keep missed-start
  decisions and broadcaster pins separate from timing.
- A peer can stop media or announce a new boundary. Playback still needs the
  viewer's own unexpired guide. An operator halt removes the player. Resume
  requires a fresh selection. A live extension preserves the same original
  and start time. A clipped replay uses the recording's original clock.

**Simulated Chrome result.** The [two-player test](../e2e/watch-guide/connected.spec.ts)
opened the main viewer and a direct compact viewer before changing the
fixture. A five-minute move appeared on the ordinary poll. Both kept the
same replay through the old start, tuned to the original at the new start,
then kept the same live player through a one-minute extension. Both stopped
on halt, resumed on a fresh guide and rejoined the clipped replay at +760s.
The guide version stayed fixed. This used simulated Junes and provider data.

The [Admin form test](../e2e/vip/tv-admin.spec.ts) also passed with simulated
Provider, Junes and media. It opened both Schedule dialogs before previewing
a Tekken 8 move. Both retained 01:00–02:00 UTC through a preview poll and
confirmation. On the first normal 30-second poll after confirmation, both
showed 01:05–02:05 UTC and the main timeline moved. Each viewer made three
guide reads in total and kept its original muted player frame.

### Connected two-viewer check

On December 20, 2026 UTC the [paired service check](local-browser-testing.md#include-the-main-viewer-and-pop-out)
passed in Chrome with the frontend working tree based on `1fa5467`,
Provider `255c114` and Junes `8b9fe4c` on disposable schema 023. The
Admin used a synthetic account with real local session and CSRF checks.
Two independent anonymous windows were open on Tekken 8 before preview.
The compact route was opened directly so that both players stayed mounted.

- Mark delayed on Strive advanced the control version to 1 and selected a
  timed backup replay without moving any reservation. The original preview
  then returned HTTP 409 on confirmation. No part of that plan took effect.
- A fresh preview listed four segments across two Eastern dates. One
  confirmation moved both ends of Tekken 8 and Tōkon five minutes later at
  control version 2. Both weekly revisions advanced from 1 to 2. The other
  six schedules stayed unchanged. Both receipts were recoverable after reload.
- Both Schedule dialogs changed the Tekken start from 05:25:16 to 05:30:16
  UTC on December 20. Each viewer made two Tekken guide reads, including
  the initial read. The guide stayed at version 1 while correction version 2
  arrived on the regular 30-second poll. Both replay offsets advanced from
  +988s to +1018s with the same muted frame, recording and seek origin.
  Neither viewer needed a reload.
- The next reservation started after Eastern midnight. Viewers without a
  weekly feed now display the next guide reservation without treating a
  draft as a playback lock. Both weekly projections were verified separately
  against the local API because development disables weekly UI reads.

At 02:29:56 UTC Junes independently confirmed that all eight guides
remained at version 1, with exactly one version 2 correction each for
Tekken and Tōkon. Both retained their original airing and program IDs.
Tōkon was beyond the 24-hour guide horizon and appeared in the correction
chain and weekly listing. Protected SF6 stayed on standby. Provider,
Dispatcher, Junes, the heartbeat and both disposable databases shut down
after the check. The local listeners and temporary handoff files were gone.

The Junes heartbeat and Twitch player were simulated. This run establishes
local schedule behavior only. It does not establish live media continuity.

## Hosted release order

1. Backend verifies the hosted 023 snapshot. Junes deploys a compatible
   API with controls off during a quiet window. Check the explicit
   `corrections` array on a fresh opt-in guide before shipping the viewers.
2. Publish the two viewers together. Verify the deployed JavaScript with
   a simulated correction, halt and resume. In the agreed read-only window,
   check one game on both surfaces. Allow one catalogue and guide per
   surface plus the main schedule. Block media and writes. Stop on error.
   An empty array proves contract support only. An actual time change
   belongs in the disposable test above.
3. Before enabling schedule changes, reload main tabs opened on older
   releases and reopen their pop-outs. Old JavaScript can keep a previous
   end time. Keep stored reservations intact so the fresh guide can reconcile
   them. Do not force a reload during an active broadcast.
4. With Provider operations still disabled, verify Backend's exact-origin
   guard on all five routes. Publish the separate Admin build. Its only hosted
   origin is `https://battleledger.io` and its API target is the configured
   QA Provider. Reject aliases, preview sites and other ports. Recheck
   anonymous, non-admin, denied and authorized paths on the published assets
   with synthetic sessions. Require an explicit Admin role and a positive
   account ID before loading the hosted Admin component.
5. Coordinate activation with Junes and Backend after both releases pass.
   Keep the approved Provider session, role checks, antiforgery, operator
   attribution and private audit in force. Backend coordinates one signed-in
   [Admin status check](https://battleledger.io/admin/tv-fgc) with the owner.
   On direct entry expect a session read and one operations status read.
   Verify readiness, synchronization and visible channels. Do not submit a
   preview or decision. Stop if the status is missing, denied or stale.

If a gate fails, keep the outstanding controls disabled and report the
failing check to the service owners. Do not roll viewers back to a build
that ignores corrections while any affected reservation is still in force.

### Viewer release receipt, December 20 UTC

- After Backend verified its 023 snapshot, Junes reported API and Worker
  `8b9fe4c` healthy with hosted controls disabled. All eight v2 guide
  responses included correction arrays and all 15 reservations kept their
  original times and identities.
- [Azure run 50584363519](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/50584363519)
  built and deployed viewer-only `1deef51`. The public entry was
  `main-PJHJYAEE.js`. The Admin screen was absent.
- At 05:12:43 and 05:12:46, Chrome loaded both public routes using the
  downloaded site assets. All five anonymous Junes reads succeeded.
  Tekken 8 game `49783`, Fireball #95, airing `30fb72ea-3e79-a23c-5796-124aaedbe02a`
  was reserved from 05:00 to 06:00. Both windows showed the correct title
  and standby without a player on guide v58 with `corrections: []`. The main
  viewer showed weekly schedule revision 151. The pop-out used just the
  catalogue and guide. Account responses and media were isolated.
- A separate offline test of the published bundles restored existing
  reservations in both viewers, applied a five-minute move and a live
  extension, stopped on halt, resumed from a fresh guide and sought a
  clipped replay at +760 seconds. The corrections and media were simulated.
  No hosted schedule was changed. The remaining release dependency at
  this check was [Backend #45](https://github.com/KDotIV/Sengoku-Backend/pull/45).

### Admin activation, December 20 UTC

1. [Backend #45](https://github.com/KDotIV/Sengoku-Backend/pull/45)
   deployed `32c7ce4` with the operator routes restricted to
   `https://battleledger.io`. The disabled deployment and sanitized 023
   snapshot passed before the Admin UI release.
2. [Azure run 50586592678](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/50586592678)
   deployed `ca546c4`, containing [Admin code `b0ca2a8`](https://github.com/KDotIV/Sengoku-FrontEnd/commit/b0ca2a831db179068617e02171415968b6dc7508)
   and the viewer verification notes. All 19 served scripts and styles
   matched the tested build. The published code passed 14 offline access
   checks and the paired viewer simulation. These used synthetic sessions
   and media.
3. Junes enabled the Worker, then the API, in quiet windows. Backend
   enabled Provider last at 05:53:49. The anonymous status request returned
   401 with `no-store`. The approved site passed the origin check. At
   05:58:11 Junes reported eight fresh schedules, a synchronized Worker
   at version zero and no decisions. All 16 protected windows were preserved.
4. The owner saw all eight channels and synchronized status on
   [TV_FGC Admin](https://battleledger.io/admin/tv-fgc). Through 05:59:27
   Backend observed four signed-in status reads from one account, all
   HTTP 200, with zero signed-in failures, status 5xx or decision events.

Keep hosted verification read-only. Use the [isolated workflow](#connected-admin-browser-check)
to exercise approvals, conflicts and receipt recovery. Provider's
[later network read](audience-monitoring-backend-handoff.md#admin-network-read)
is independent of the five scheduling routes and has no Angular UI.

## Acceptance

- **Junes** test matching and conflicting game evidence, mixed Twitch and
  YouTube endpoints, unknown categories, missing polls, grace boundaries,
  late originals, breaks, and races between claims and admin confirmation.
- **Provider** test role revocation, CSRF, duplicate commands, stale
  versions, audit recovery and atomic multi-channel changes. Recheck
  permissions, snapshot compatibility and private audit isolation.
- **Frontend** both players follow only a fresh `/guide?missedStart=1&corrections=2`.
  Keep the planned title on the timeline and show actual backup coverage
  in the player. Test direct standby → live backup → original at unchanged
  guide version, timed fallback, stale responses, reload and hidden resume.
  Test schedule edits separately with clients already open, draft-to-locked
  day changes, DST, expired previews and an intervening live claim.
- **Joint** record the same airing, guide decisions and UTC times alongside
  moving gameplay in both Firefox windows. A late join or a synthetic
  transition cannot establish the full browser sequence.

Frontend `1fa5467` with the local [delayed-bracket tests](../src/app/components/watch-guide/watch-guide.state.spec.ts)
passed 86 focused synthetic unit tests. At the normal 30-second polling
interval, the two new cases retain standby at five minutes, accept a direct
revision 2 live backup, then revision 3 from the same airing without
refreshing the page. These tests supply guide responses. They do not
exercise Junes detection, admin actions or live media. Both
[simulated browser checks](../e2e/watch-guide/connected.spec.ts) also
passed in Chrome, covering timed replay, live backup, original reclaim
and rejection of a stale backup on reload or pop-out return.
