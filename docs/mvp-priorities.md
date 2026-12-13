# BattleLedger MVP priorities

Updated December 12, 2026. Frontend `0f20cf2` is deployed. Reviewed Backend
`717060e` and the [Junes rollout report](../../Sengoku-Junes/docs/watch-guide-request-limits.md#qa-evidence-and-outstanding-acceptance)
at `fc31060` for API `3b63bea`.
**Junes QA enforcement is active.** Check shared-network impact, monitoring,
database capacity and browser recovery before closing P0.
The [continuous QA run](../../Sengoku-Junes/docs/continuous-programming.md)
is armed separately. Actual live takeover and timed return remain open.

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

- [QA preview #4](watch-guide-integration-handoff.md#qa-preview-and-api-access)
  passed CI and synthetic 429 and 503 recovery checks. Both APIs denied the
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

[Junes' isolated tests](junes-request-limits-handoff.md#isolated-results)
allowed all 211 reads in `Observe`. The 100/minute public threshold was
never reached. Three simultaneous starts exceeded 20/s on 7 of 27 reads.
Four staggered viewers exceeded 60 catalogue/guide reads per minute on
12 of 72. Four synchronized viewers crossed at least one threshold on
32 of 72. A single viewer, including pop-out and return, stayed within limits.
Junes [verified `3b63bea` on QA](junes-request-limits-handoff.md#qa-rollout).
The extended sample of 153 admitted reads included two guide 500s after
startup, with no 429s or counter failures. Database reliability remains open.

The [QA rollout decision](junes-request-limits-handoff.md) retains 100/minute,
20/second and 60 catalogue/guide reads per minute per IP. Track results in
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

## P0 — release gates for Watch Guide

| Order | Owner | Acceptance |
| --- | --- | --- |
| 1 | Owner and Junes operator | Confirm the continuous QA roster, readiness and monitoring coverage. [Before #235](watch-guide-twitch-pilot.md#before-the-window), recheck the exact edition, Twitch feed and dated window. |
| 2 | Junes operator and frontend | [During the approved window](watch-guide-twitch-pilot.md#during-separately-approved-monitoring), correlate fresh Twitch liveness, game 33945 and an active streamed set. Match the same session in public live and guide reads. Keep acceptance open if nothing qualifies. |
| 3 | Frontend | [Check the viewer](watch-guide-twitch-pilot.md#viewer-checks-on-both-origins) for advancing Strive video, sound on selection, explicit mute, fullscreen, phone fallback and removal of expired media. Record redirects separately. |
| 4 | Owner, operator and frontend | [Close the #235 check](watch-guide-twitch-pilot.md#closeout-and-handback) at cutoff or earlier stop. Confirm the pilot session expires and the viewer follows the current guide. The wider QA run remains scheduled. |
| 5 | Frontend and Junes | Verify replay interruption and timed return only during an approved overlap on the same channel. Verify a curated live podcast separately. Confirm YouTube per-video status handling and outstanding [provider checks](watch-guide-integration-handoff.md#release-checks-still-open) during future approved programming. |

The [continuous schedule](../../Sengoku-Junes/docs/continuous-programming.md#eastern-dates-in-2026)
runs December 13 at 4 PM through the start of December 20 EST.
**TNS Strive #235 remains Monday, December 14, 7:30–11:59 PM EST.**
Verify entry, transitions, midnight rollover and final standby. Record live
takeover and timed return separately. Detecting unscheduled
changes between the viewer's 30-second reads needs a
[Junes notification contract](watch-guide-integration-handoff.md#junes-handoff-for-immediate-live-interruptions).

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
