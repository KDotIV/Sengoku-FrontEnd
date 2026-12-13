# BattleLedger MVP priorities

**December 13, 2026 · Watch Guide traffic is P0.** Junes verified two
independent network paths in Azure and 600 simulated peers locally.
The hosted 600-viewer target and guide 503 recovery remain open.

## P0 — release gates for Watch Guide

1. **Junes and Backend** diagnose the [guide 503 clusters](junes-request-limits-handoff.md#incident-evidence-and-ownership),
   verify recovery in Azure and correlate batch waits, pool checkouts,
   new connections and database headroom. Separate shared venue limits
   from distinct network traffic. Keep the 600-viewer gate open.
2. **Frontend and Junes** preserve [exclusive live windows](watch-guide-integration-handoff.md#exclusive-live-windows)
   during recovery. Verify the deployed grid, details, inline player
   and pop-out agree. Observe moving video, commentary and breaks. Verify
   standby on lost proof, same-owner return and a fresh guide at the end.
   Test a clipped replay against `sourceStartsAt` and the returned offset.
3. **Operations** confirm database headroom and monitoring. Keep release
   capacity open until representative shared-address and Azure traffic checks.

The [December 12 baseline](watch-guide-integration-handoff.md#december-12-pilot-baseline)
passed 24 synthetic Chrome checks and 19 connected Firefox checks.
BattleLedger showed eight channels at 1440px and 390px. All three dated tournament
records matched. Real media was blocked during that deployed check.

| When (EST) | Owner | Evidence needed |
| --- | --- | --- |
| Sunday before 3 PM | Owner, Backend and Junes | Confirm monitoring and stop coverage, [database headroom](junes-request-limits-handoff.md#sunday-database-readiness), no recurring guide failures and healthy hosts. |
| Sunday 3 PM | Junes and Frontend | [All 16 staged recordings](watch-guide-timeline-handoff.md#qa-browser-evidence--december-13-2026) matched the weekly grid and all eight countdowns passed. |
| Sunday 4 PM, 6 PM and 7 PM | Frontend and Junes | Check all eight channels at launch. Watch 4o4 Fatal Fury bracket `1773359` at 6 PM, then TNS Avatar #8. [Match the live session](watch-guide-sunday-pilot.md#on-air-checks), confirm moving video, audio, fullscreen, pop-out and mobile fallback. Record replay interruption and timed return separately. |
| Midnight into Monday and across the run | Frontend and Junes | [Record each game's entry, transition and midnight revision](watch-guide-sunday-pilot.md#record-results). Verify a newly discovered recording reaches air. Confirm final standby after the December 20 cutoff and any final recording. |
| Monday 7:30–11:59 PM | Owner, Junes and Frontend | Follow the separate [Strive #235 checklist](watch-guide-twitch-pilot.md) for the approved Twitch feed, owner, player and expiry. Apply the exclusive rule throughout the approved interval. |

Keep missing live coverage **unobserved**. The [continuous run](../../Sengoku-Junes/docs/continuous-programming.md)
does not schedule a podcast. Junes confirmed [per-video YouTube eligibility](watch-guide-integration-handoff.md#december-12-pilot-baseline).
An unscheduled arrival can take one 30-second poll plus request time to appear.
Faster detection would require a [Junes notification contract](watch-guide-integration-handoff.md#junes-handoff-for-immediate-live-interruptions).

## Seven-day Watch Guide acceptance

The [timeline handoff](watch-guide-timeline-handoff.md) tracks five-hour
windows across seven Eastern dates. Junes owns the current lock, the six
expected days, ranking and schedule publication. The
[public weekly check](watch-guide-timeline-handoff.md#qa-browser-evidence--december-13-2026)
passed with 400 forecast replays before staging and 391 after it.
Verify full-height expected streams and the Eastern midnight lock. The six
following draft days can change. Only a fresh guide can start playback.

## Single frontend and production release

**December 12 owner decision.** Keep [BattleLedger](https://battleledger.io)
as the only standing frontend to control costs. Use local tests and approved
checks on the existing site. Keep temporary PR previews outside both API
allowlists. A separate QA frontend, QA subdomain and preview access to
authenticated accounts are outside the current plan.

**Deferred until production release**

- [ ] **Frontend and API owners** confirm the production Provider and Junes
  URLs, TLS and rollback targets. The [current build](../src/environments/environment-api.prod.ts)
  points to both QA APIs. Verify the actual browser destinations after release.
- [ ] **API owners** review each exact HTTPS frontend origin. Keep CORS in
  the applications and exclude wildcards, paths, trailing slashes and temporary
  preview hosts. Review every entry before replacing a list. Explicit Junes
  settings replace its fallback origins. An Azure hostname that redirects to
  BattleLedger does not establish a second browser origin for testing.
- [ ] **Provider** verify `Authentication__AllowedOrigins__<index>`, sign-in,
  session persistence, sign-out, CSRF preflight and rejection of invalid tokens.
  Check Secure, HttpOnly and SameSite cookie behavior in supported browsers.
  Prefer same-site API hosting if available. See the
  [account contract](../../Sengoku-Backend/docs/account-authentication.md).
- [ ] **Junes** verify `Frontend__AllowedOrigins__<index>` and anonymous,
  credential-free catalogue and guide GETs. Preserve the
  [read policy](../../Sengoku-Junes/src/Junes.Api/ApiHost.cs) and keep admin
  keys out of the browser.
- [ ] **Frontend and operations** verify public leagues and guides from the
  approved origin, denial from an unrelated origin and a temporary preview,
  and [browser recovery](watch-guide-integration-handoff.md#rate-limit-browser-checks)
  from controlled 429 and 503 responses. Confirm readable `Retry-After` on
  rate limits, monitoring, capacity, alert delivery and rollback readiness.

## Completed — Watch Guide deployment

- [Azure deployed `c070d1c`](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49165388657).
  Chrome completed [10/10 public reads](watch-guide-integration-handoff.md#deployed-traffic-controls)
  at 21:24:54–59 UTC. Tekken still returned the previous replay.
- [Main deployment `3767261`](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49063472543)
  published documentation changes with the existing `0f20cf2` application.
  Azure removed [PR #4's preview](watch-guide-integration-handoff.md#qa-preview-and-api-access).
  The preview passed CI and synthetic 429 and 503 recovery checks. Both APIs denied the
  preview origin through CORS. BattleLedger loaded all eight channel rows and
  public leagues with the same frontend build.
- [Azure deployed the browser request controls](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49059524186).
  BattleLedger loaded all eight QA guides at desktop and phone widths and
  passed the pop-out return check. The 429 recovery check used intercepted
  responses. The Azure hostname redirected to BattleLedger during this run.
- [Earlier Watch Guide deployment](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49023754495).
  BattleLedger and the Azure default hostname served the expected bundles.
  Both passed anonymous reads for all eight games, channel switching, standby
  and Schedule at 1440px and 390px, plus desktop navigation and standby fullscreen.
- BattleLedger played the UMvC3 YouTube replay muted, resumed after pause
  and returned to standby at the end of its first airing. The game
  stayed selected and the player was removed. Installed Firefox and Chrome
  also passed timed rejoin checks locally. See the
  [deployment results and limits](watch-guide-integration-handoff.md#december-12-deployment-results).

## Request limits and monitoring

Junes' [600-viewer rehearsal](../../Sengoku-Junes/docs/watch-guide-request-limits.md#december-13-traffic-response)
passed 16,560 reads with distinct synthetic peers on loopback. Real Azure
capacity, venue Wi-Fi, client attribution and provider playback remain open.
See the [opening incidents](junes-request-limits-handoff.md#december-13-p0-mitigation-for-600-expected-viewers)
for the observed 429s and database acquisition 503s.

[Junes' isolated tests](junes-request-limits-handoff.md#isolated-results)
allowed all 211 reads in `Observe`. The 100/minute public threshold was
never reached. Three simultaneous starts exceeded 20/s on 7 of 27 reads.
Four staggered viewers exceeded 60 catalogue/guide reads per minute on
12 of 72. Four synchronized viewers crossed at least one threshold on
32 of 72. A single viewer, including pop-out and return, stayed within limits.
Junes [verified `3b63bea` in Enforce mode on QA](junes-request-limits-handoff.md#qa-rollout).
The extended sample of 153 admitted reads included two guide 500s after
startup, with no 429s or counter failures. A later 53-read sample succeeded.
Database reliability remains open. Keep deliberate rejection tests, venue
load simulations and rollback rehearsals separate from Sunday's viewing.
The P0 items below remain release requirements.

The [QA rollout decision](junes-request-limits-handoff.md) retains 100/minute,
20/second and 60 combined catalogue, guide and schedule reads per minute per IP. Track results in
the [remaining verification checklist](junes-request-limits-handoff.md#remaining-verification).
Production thresholds remain open.

| Priority | Owner | Acceptance |
| --- | --- | --- |
| P0 | Junes and Azure operations | Verify trusted client IPs on direct and edge paths, distinct and shared clients, counter failure behavior and shared counters before scale-out. |
| P0 | Junes and owner | Verify exported metrics and alerts. Measure venue starts, transitions, reconnects and database headroom. Agree on thresholds with room for normal traffic. |
| P0 | Frontend and Junes | [Verify real browser responses](watch-guide-integration-handoff.md#rate-limit-browser-checks) in a controlled environment, including CORS, `Retry-After`, 429 and 503 recovery, pop-out and same-version withdrawal. |
| P0 | Owner and operations | Rehearse rollback to `Observe` or `Disabled` across instances. Record the production decision, owner and rollback triggers. |
| P0 | [Provider](backend-request-limits-handoff.md) | Independently measure the proposed 100/minute and 20/second per IP, preserve existing policies and verify readable 429s. |
| P1 | Provider and Azure operations | Evaluate 30 expensive searches per IP per minute. Review WAF coverage, response behavior and cost against measured traffic. |

## P1 — frontend work that can proceed in parallel

| Order | Work | Acceptance |
| --- | --- | --- |
| 1 | Event Feeds | [Provider requires Admin and ownership](../../Sengoku-Backend/docs/event-feeds.md#admin-only-delivery-history). On mid-session denial, refresh session state and remove stale history controls while preserving ordinary subscriptions. Fix the local workflow test to return to the list before selecting My Subscriptions. Verify one authorized Discord digest across cooldown, newly matching events, limits and duplicate prevention. |
| 2 | Tournament Finder and Home | Match [Provider search](../../Sengoku-Backend/SengokuProvider.API/Controllers/EventController.cs) with one supported priority, remove inactive National, handle no results and missing regions, parse UTC dates safely and use the returned event link. Verify game IDs independently of the Junes roster. Online-only browsing needs an approved public search contract if requested. |
| 3 | VIP administration | Shared catalogue and synthetic save, conflict and disable tests are complete. Verify the deployed picker, role restrictions, CSRF, version conflicts and disable with an authorized test source. |
| 4 | Accounts and BracketRunner | Recheck registration with and without linking, real OAuth callback, session persistence, league registration, snapshot generation and anonymous sharing on the deployed build. Record public evidence only. |
| 5 | Watch Guide automation | Investigate [YouTube error 5 in test browsers](watch-guide-integration-handoff.md#youtube-startup-investigation-december-12) separately. Keep real media progress assertions and synthetic regression checks. Never replay the expired UMvC3 slot. |

## P1 — waiting for Backend

- [Channel requests](vip-source-request-handoff.md) require durable authenticated
  submission, deduplication, own-status reads and administrator review before
  building the member form and review queue. No automatic VIP enablement.
- [BracketRunner matchup context](bracket-runner-matchup-context-handoff.md) requires
  distinct prefixes, current and potential meeting rounds and ordered prerequisite
  opponents in stored and public snapshots. Preserve existing unknown labels.
- Backend should verify [state search recovery](../../Sengoku-Backend/docs/catalog-integrity-repair.md#state-searches-and-repeated-venues)
  after the venue and retry fixes. Missing tournaments can affect Finder and feeds.
  The latest Backend handoff confirms all 16 TNS receipts, including both 2XKO
  brackets. No manual re-import is needed for these jobs.

## P2 — regression and later enhancements

Verify published league standings and schedule on the deployed build including
a populated and a published-empty league. The [standings cutover](league-standings-acceptance.md),
configurable feed cooldowns, completed match history, registration flow and
VIP editor are implemented. SignalR, advanced program management and additional
social or email destinations remain outside this release plan.
