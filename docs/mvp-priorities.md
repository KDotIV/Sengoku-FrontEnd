# BattleLedger MVP priorities

Updated December 12, 2026. Reviewed frontend `eb63728`, Backend `8f20f83`
and Junes `f8ef462`, plus the [Junes rehearsal and demo update](watch-guide-integration-handoff.md#rehearsal-and-demo-coverage).
The next decision is whether to activate discovery for
**TNS Strive #235 on Monday, December 14, 7:30–11:59 PM EST**. The owner
confirmed monitoring coverage. The #235 runbook requires separate approval
before activating discovery.

## Completed — Watch Guide deployment

- [Azure deployed both Watch Guide commits](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49023754495).
  BattleLedger and the Azure default hostname served the expected bundles.
  Both passed anonymous reads for all eight games, channel switching, standby
  and Schedule at 1440px and 390px, plus desktop navigation and standby fullscreen.
- BattleLedger played the UMvC3 YouTube replay muted, resumed after pause
  and returned to standby at the end of its first airing. The game
  stayed selected and the player was removed. Installed Firefox and Chrome
  also passed timed rejoin checks locally. See the
  [deployment results and limits](watch-guide-integration-handoff.md#december-12-deployment-results).

## Request limits and monitoring

December 12 follow-up against frontend `e3b9976`, Backend `717060e` and
Junes `f9599ae`. The [continuous QA handoff](../../Sengoku-Junes/docs/continuous-programming.md)
supersedes the earlier five-hour programming plan. These request limits are
proposals. No discovery, API or Azure settings changed in this work.

| Priority | Owner | Acceptance |
| --- | --- | --- |
| P0 | [Junes](junes-request-limits-handoff.md) and [Backend](backend-request-limits-handoff.md) | Measure 100 requests per IP per minute and 20 per second per API. Test a combined 60 per IP per minute for Junes catalogue and guide reads. Validate venue traffic before enforcement and expose `Retry-After` on 429s. |
| P1 | Provider and Azure operations | Evaluate 30 expensive searches per IP per minute. Review WAF coverage, alerts and cost against observed traffic. |
| P1 | Frontend | [Browser request controls](watch-guide-integration-handoff.md#frontend-request-controls) cover duplicate public reads, repeated interactions and guide recovery. Verify deployed responses after the API owners publish their limits. |

## P0 — release gates for Watch Guide

| Order | Owner | Acceptance |
| --- | --- | --- |
| 1 | Owner and Junes operator | [Before #235](watch-guide-twitch-pilot.md#before-the-window), reconfirm coverage, edition, single expected Twitch feed, monitoring and stop readiness. Record the activation decision. |
| 2 | Junes operator and frontend | [During the approved window](watch-guide-twitch-pilot.md#during-separately-approved-monitoring), correlate fresh Twitch liveness, game 33945 and an active streamed set. Match the same session in public live and guide reads. Keep acceptance open if nothing qualifies. |
| 3 | Frontend | [Check both deployed hosts](watch-guide-twitch-pilot.md#viewer-checks-on-both-origins) for advancing Strive video, sound on selection, explicit mute, fullscreen, phone fallback and removal of expired media. |
| 4 | Owner, operator and frontend | [Close the pilot](watch-guide-twitch-pilot.md#closeout-and-handback) at the cutoff or earlier stop. Confirm shutdown, public disappearance and the selected channel's return to current programming. |
| 5 | Frontend and Junes | Verify replay interruption and timed return only during an approved overlap on the same channel. Verify a curated live podcast separately. Confirm YouTube per-video status handling and outstanding [provider checks](watch-guide-integration-handoff.md#release-checks-still-open) during future approved programming. |

The approved December 14–19 demo window is 2–7 PM EST daily. The last recording may
finish later and overlap #235. Verify the actual guide at entry and exit.
Record live takeover and timed return separately. Standby is valid when
no program remains. Detecting unscheduled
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
