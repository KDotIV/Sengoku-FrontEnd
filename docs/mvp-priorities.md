# BattleLedger MVP priorities

**December 27, 2026 · TV_FGC.** The hosted viewers and Admin controls are
enabled. QA runs across eight channels until stopped. The two main gaps
are a complete live takeover and reclaim in both players and evidence that
Azure can sustain 600 concurrent viewers. See the
[revision map](current-integration-context.md#december-27-release-map).

## P0 — release gates for TV_FGC

| Owner | Next acceptance check | Evidence so far |
| --- | --- | --- |
| Frontend, Junes and owner | Open both Firefox windows during standby for [one eligible airing](watch-guide-missed-start.md#next-live-observation). Record the live backup and original returning with moving video and UTC times in each window. | SF6 was already moving when the owner joined. Junes recorded both claims on a separate Tekken airing. Neither establishes the full browser sequence. |
| Frontend and Junes | Verify [exclusive ownership](watch-guide-integration-handoff.md#exclusive-live-windows) through breaks, loss of proof, recovery and expiry. Check both players, lineup and details against fresh guides. Check clipped replay offsets from `sourceStartsAt`. | Firefox showed live Tekken after the pre-roll. The owner confirmed Sunday Streets #57. The earlier [ICFC replay](tv-fgc-early-end-handoff.md) and automated motion remain open. |
| Frontend and owner | Check [physical iPhone playback](watch-guide-integration-handoff.md#mobile-player) on Twitch and YouTube, including Play, sound, rotation, expanded view and return. | Chrome and WebKit passed with synthetic media at phone widths. Device playback remains open. |
| Junes, Backend and operations | Validate [shared Wi-Fi, cold and idle recovery and 600 hosted viewers](#request-limits-and-monitoring) with known concurrency, latency, failure and pool measurements. Verify alert delivery and rollback. | Two independent Azure paths passed. The 600-peer test ran locally. One cold physical connection timeout was confirmed. |
| Junes | Check a smaller bracket admitted through [verified history](../../Sengoku-Junes/docs/tournament-inventory.md#bracket-admission) and confirm existing locks survive polling and Eastern rollover. | Worker `8597f75` refreshed eight schedules twice and kept 14 locks. Both observed eligible feeds qualified directly. The history exception passed locally. |
| Backend | Independently restore the fresh 024 package and update the repository pin. Keep [snapshot evidence](current-integration-context.md#december-27-release-map) separate from real playback. | [PR #50](https://github.com/KDotIV/Sengoku-Backend/pull/50) deployed both hosts. The [first 024 job](https://github.com/KDotIV/Sengoku-Backend/actions/runs/52169354174/job/161322258732) passed capture, sanitization, publication and download verification. |

**Hosted Admin verification passed.** Both viewers use
`missedStart=1&corrections=2`. The [deployed viewer check](tv-fgc-delayed-brackets.md#viewer-release-receipt-december-20-utc)
preceded [Admin activation](tv-fgc-delayed-brackets.md#admin-activation-december-20-utc).
The owner saw the synchronized Worker and all eight channels. Keep Mark
delayed, stale-plan rejection, multi-channel confirmation and receipt
recovery in the [isolated browser suite](tv-fgc-delayed-brackets.md#connected-admin-browser-check).
The [two open viewers](tv-fgc-delayed-brackets.md#connected-two-viewer-check)
applied a local schedule change with simulated media. Never use a real
schedule change as a test.

## Audience monitoring

The [monitoring tracker](audience-monitoring-plan.md#work-tracker) separates
service activity, browser estimates, actual playback and database demand.
The current MVP covers services only.

| Work | Status and remaining decisions |
| --- | --- |
| AUD-01 and AUD-04 | Backend verified the [private health workbook](audience-monitoring-azure.md#operator-view) and one Owner test email. [Junes](audience-monitoring-junes-handoff.md) supplies aggregate active, peak, daily and weekly network counts. [Provider](audience-monitoring-backend-handoff.md#admin-network-read) separately verified a restricted Admin read with five-minute inactivity expiry. The dashboard contains no address list. |
| P0 · AUD-02 and AUD-03 | Review access, retention, cost and rollback for scope changes. Validate pool demand and capacity. Agree on ongoing alert rules, owner and backup delivery. |
| Deferred · AUD-05–09 | Browser SDK, deduplicated heartbeat, playback by channel, audience history and optional analytics require a separate decision. No Frontend IP list or visitor collection is part of this MVP. |

## Pilot evidence

The [December 12 baseline](watch-guide-integration-handoff.md#december-12-pilot-baseline)
passed 24 synthetic Chrome and 19 connected Firefox checks. The deployed
check showed eight channels at 1440px and 390px with real media blocked.
The [December 13 pilot](watch-guide-sunday-pilot.md#record-results) matched
all 16 staged recordings and eight countdowns. TNS opening playback was
verified in one desktop browser. Keep missing results for the
[separate Strive pilot](watch-guide-twitch-pilot.md) unobserved.

[Continuous QA](../../Sengoku-Junes/docs/continuous-programming.md#ongoing-qa)
supersedes the December 20 cutoff. Check transitions against the current
airing and Eastern date. A newly eligible live selection can take one
30-second poll plus request time to appear. Faster detection would require a
[Junes notification contract](watch-guide-integration-handoff.md#junes-handoff-for-immediate-live-interruptions).

## Seven-day TV_FGC acceptance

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

## Completed — TV_FGC deployment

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
- [Earlier TV_FGC deployment](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49023754495).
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
passed 42,960 loopback reads, including the initial 16,560 and five
refresh waves. Two external paths on one Azure instance were distinguished.
Hosted capacity, shared Wi-Fi, broader ingress checks and reliable cold
starts remain open. Three full-lineup starts behind one IP can demand
[75 reads in the first minute](junes-request-limits-handoff.md#opening-baseline)
against a shared allowance of 60.
See the [opening incidents](junes-request-limits-handoff.md#december-13-p0-mitigation-for-600-expected-viewers)
for the observed 429s and database acquisition 503s.

[Junes' isolated tests](junes-request-limits-handoff.md#isolated-results)
allowed all 211 reads in `Observe`. The 100/minute public threshold was
never reached. Three simultaneous starts exceeded 20/s on 7 of 27 reads.
Four staggered viewers exceeded 60 catalogue/guide reads per minute on
12 of 72. Four synchronized viewers crossed at least one threshold on
32 of 72. A single viewer, including pop-out and return, stayed within limits.
Junes [verified `3b63bea` in Enforce mode on QA](junes-request-limits-handoff.md#qa-rollout).
The earlier sample of 153 admitted reads included two guide 500s after
startup. The later [three-hour baseline](../../Sengoku-Backend/docs/aud-03-capacity.md)
covered 2,956 TV reads with 11 guide 503s and zero 429s. That interval
started after the nine opening 429s. The 1,749 successful steady-state
reads did not include a long idle interval. Verify cold opens, idle
reopens and pool waits separately. Junes also passed a local two-process
Redis check. Hosted counter sharing still needs evidence before scale-out.
Keep deliberate rejection and load tests separate from public viewing.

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
| 5 | TV_FGC automation | Investigate [YouTube error 5 in test browsers](watch-guide-integration-handoff.md#youtube-startup-investigation-december-12) separately. Keep real media progress assertions and synthetic regression checks. Never replay the expired UMvC3 slot. |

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
