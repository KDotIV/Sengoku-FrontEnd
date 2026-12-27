# Sengoku-Backend handoff for Provider request limits

**December 27, 2026 review · Provider-wide limits remain proposed.** The Backend
source reviewed at `e18dcaf` and merged in [PR #50](https://github.com/KDotIV/Sengoku-Backend/pull/50)
still has the two named policies below.
Backend owns rollout and must validate the proposed thresholds against
Provider traffic. [Junes public TV limits](junes-request-limits-handoff.md)
apply to a separate API.

## Evidence since the December 12 proposal

- The [AUD-03 baseline](../../Sengoku-Backend/docs/aud-03-capacity.md#separate-service-boundaries)
  covers December 13 at 21:25 to December 14 at 00:25 UTC, end exclusive.
  Provider recorded zero 429s in 71 final HTTP operations, including 16
  signed-out Session responses (401). During deployment jobs, Provider
  recorded seven 503s and Dispatcher one. Dispatcher separately recorded 400
  outbound Start.gg 429s in 4,837 attempts, including retries. Keep each
  series separate when investigating a visitor report.
- The [December 14 pool review](../../Sengoku-Backend/docs/aud-03-capacity.md#connection-budget)
  found maximums of 100 each for the Provider and Dispatcher main pools,
  plus separate data sources, against 35 ordinary PostgreSQL slots.
  The proposed combined Backend budget is 12 connections. Measure
  actual occupancy, nested readiness calls, concurrent jobs and overlap
  during restarts before choosing caps. See the
  [audience monitoring handoff](audience-monitoring-backend-handoff.md).
- The [December 20 QA verification](../../Sengoku-Backend/docs/tv-fgc-operator-controls.md#december-20-qa-verification)
  covers a separate Admin-only read of recent Junes TV addresses. It
  requires the exact BattleLedger origin and a current Admin session.
  The private workbook contains aggregate counts only. This service-only
  feature supplies no Provider traffic threshold or browser count.
- **Open venue check.** [Junes simulations](junes-request-limits-handoff.md#isolated-results)
  found burst crossings with three simultaneous viewers. Measure Provider
  independently for staggered and synchronized arrivals behind one IP
  and for clients on separate networks.

## Current behavior

The December 12 review of Frontend `0f20cf2` and Backend `717060e`
[confirmed public league reads](watch-guide-integration-handoff.md#qa-preview-and-api-access)
from BattleLedger. The temporary preview origin received no usable CORS grant. The
[deployed browser controls](watch-guide-integration-handoff.md#frontend-request-controls)
cover repeated searches. Provider rejection and recovery remain unverified
on the deployed service. The [Start.gg request throttler](../../Sengoku-Backend/SengokuProvider.Library/Services/Common/RequestThrottler.cs)
manages outbound requests separately from incoming visitor traffic. The
[frontend build](../src/environments/environment-api.prod.ts) calls the QA
Provider directly. The [Provider pipeline](../../Sengoku-Backend/SengokuProvider.API/ProviderApplication.cs)
runs its rate limiter after authentication. The
[two named policies](../../Sengoku-Backend/SengokuProvider.Library/Configurations/AccountAuthenticationConfiguration.cs)
reject excess requests immediately with HTTP 429 in fixed 60,000 ms windows.

| Existing policy | Shared allowance per API instance |
| --- | --- |
| `account-entry` | 10 per remote IP across login, registration, Start.gg authorization and selected Event Feed and Discord operations |
| `bracket-runner` | 20 per account, with IP fallback, across authenticated lookup and snapshot creation or refresh |

Neither policy covers public [Tournament Finder searches](../../Sengoku-Backend/SengokuProvider.API/Controllers/EventController.cs),
[league standings](../../Sengoku-Backend/SengokuProvider.API/Controllers/LeagueController.cs)
or [shared snapshot reads](../../Sengoku-Backend/SengokuProvider.API/Controllers/PlayerController.cs).
The December 12 read-only Azure review found no visible Front Door, WAF
or API Management resource in the inspected subscription. Recheck the
current ingress and counter topology before an enforcement decision.

## Proposed limits

| Priority | Scope | Requests per client IP | Window |
| --- | --- | ---: | ---: |
| P0 | All Provider API operations, including anonymous reads | 100 | 60,000 ms |
| P0 | Short bursts across the same operations | 20 | 1,000 ms |
| P1 | Expensive searches, starting with `GET /api/events/QueryEventsByLocation` | 30 | 60,000 ms |

Apply all applicable limits together. A search counts toward both P0 limits
and the search allowance regardless of its filter values. Preserve the stricter
named limits, shared snapshot cooldowns, session, CSRF and role checks. Decide
and document treatment of preflight, health checks and internal callers. Keep
browser preflight functional. Reject excess traffic before expensive work.

Use a client IP resolved only through [trusted proxies](../../Sengoku-Backend/docs/account-authentication.md).
Enforce the Provider limits across replicas and cover direct API access. Specify
window semantics, counter expiry and behavior during a counter service outage.
[ASP.NET Core counters](https://learn.microsoft.com/en-us/aspnet/core/performance/rate-limit?view=aspnetcore-10.0#rate-limiting-with-multiple-app-instances)
are local to each process. Junes has its own budget. Frontend deduplication
and the 400 ms interaction guard reduce routine traffic only.

## Browser contract

- For a quota rejection return HTTP 429 without queueing or executing the
  operation. Send [`Retry-After`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After)
  in whole seconds rounded up to the next allowed attempt. Apply the existing
  credentialed CORS policy on errors and [expose the header](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Expose-Headers)
  alongside `Location`. Today only `Location` is exposed and the named policies
  set no explicit retry delay.
- Preserve the [snapshot cooldown response](../../Sengoku-Backend/docs/registration-bracket-runner-integration.md)
  with the current watch, `refreshAllowedAt` and `Retry-After`. A generic 429 can
  omit the watch. The [frontend](../src/app/services/bracket-snapshot.service.ts)
  distinguishes these cases. Do not automatically replay writes.

## Acceptance and rollout

1. Use isolated tests with controlled time to verify each threshold, rejection
   of the next request, recovery after the window, independent clients and
   combined limits across replicas. Verify rejected work causes no mutation
   or upstream call. Preserve the existing account and snapshot tests.
2. Verify browser-readable 429s from an approved origin, current preflight and
   credential behavior, and continuing denial of unapproved origins. Exercise
   public snapshot polling, league reads, sign-in and search at normal volume.
3. Measure expected rejections before enforcement, including multiple attendees
   sharing one venue IP. Track aggregate request counts, 429s by route and
   policy, latency, upstream load and failures. Exclude secrets, identities,
   full URLs and request bodies. Define alerts and a rollback procedure.
4. **P1 Azure review.** Compare observed traffic and monthly cost with
   [Front Door WAF](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-rate-limit).
   Its minute-scale windows and per-edge counts need separate one-second
   enforcement. Review origin coverage with operations before purchasing.
5. Return the tested and deployed revisions, effective thresholds, exceptions,
   sanitized browser evidence and any remaining gaps to the frontend team.
