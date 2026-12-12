# BattleLedger MVP priorities

Updated December 12, 2026 after frontend Watch Guide implementation.
Reviewed frontend base `0b68e1f`, Backend through `8f20f83` and Junes `f8ef462`.
The connected viewer is implemented locally. Frontend deployment and successful
provider playback are still open. No account, deployment or worker changes are
authorized by this list.

## P0 — release gates for Watch Guide

| Order | Owner | Acceptance |
| --- | --- | --- |
| 1 | Frontend and Junes | Resolve YouTube error 5 during an approved replay. Check actual progress at the scheduled position, pause, rejoin and slot expiry. Confirm YouTube per-video status handling. The [QA handback](watch-guide-integration-handoff.md) records the time, revisions, real data and failed player check. |
| 2 | Frontend and deployment owner | After an authorized deployment, verify anonymous reads, native playback and fullscreen on BattleLedger and Azure. Check desktop and phone layouts, including external playback when too small. |
| 3 | Junes operator and frontend | Confirm monitoring coverage and approval before the [Strive pilot](../../Sengoku-Junes/docs/tournament-pilot.md) planned for December 14, 7:30–11:59 PM Eastern. Staging is complete. Verify a qualified live tournament through discovery, both public reads and real playback. Check live interruption and return to the current program. Verify a separately approved curated podcast when available. |

The time-sensitive pilot needs coordination in parallel with the replay check.
Junes owns all publication and activation. Preserve disabled polling until separately
authorized. A catalogue entry alone cannot supply programming.

## P1 — frontend work that can proceed in parallel

| Order | Work | Acceptance |
| --- | --- | --- |
| 1 | Event Feeds | [Provider requires Admin and ownership](../../Sengoku-Backend/docs/event-feeds.md#admin-only-delivery-history). On mid-session denial, refresh session state and remove stale history controls while preserving ordinary subscriptions. Fix the local workflow test to return to the list before selecting My Subscriptions. Verify one authorized Discord digest across cooldown, newly matching events, limits and duplicate prevention. |
| 2 | Tournament Finder and Home | Match [Provider search](../../Sengoku-Backend/SengokuProvider.API/Controllers/EventController.cs) with one supported priority, remove inactive National, handle no results and missing regions, parse UTC dates safely and use the returned event link. Verify game IDs independently of the Junes roster. Online-only browsing needs an approved public search contract if requested. |
| 3 | VIP administration | Shared catalogue and synthetic save, conflict and disable tests are complete. Verify the deployed picker, role restrictions, CSRF, version conflicts and disable with an authorized test source. |
| 4 | Accounts and BracketRunner | Recheck registration with and without linking, real OAuth callback, session persistence, league registration, snapshot generation and anonymous sharing on the deployed build. Record public evidence only. |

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
