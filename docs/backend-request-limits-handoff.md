# Sengoku-Backend handoff for Provider request limits

**December 12, 2026 · Proposed for Provider and Azure operations.** Validate
the thresholds below against legitimate traffic before enforcement. Backend
owns the implementation and rollout. This review changed no service or Azure
settings and sent no load to deployed APIs. The
[Junes handoff](junes-request-limits-handoff.md) covers Watch Guide separately.

**Shared venue follow-up.** [Junes simulations](junes-request-limits-handoff.md#isolated-results)
found burst crossings with three simultaneous viewers. The Provider proposal
still needs its own traffic measurements. Include staggered and synchronized
arrivals behind one IP, plus independent clients. Keep Junes TV reads and
outbound Start.gg calls out of the Provider inbound counts.

**Sunday, December 13.** Before [3 PM EST](watch-guide-sunday-pilot.md#preflight),
coordinate the [PostgreSQL capacity review](junes-request-limits-handoff.md#sunday-database-readiness)
with Junes. Confirm Provider and Dispatcher pool demand, replica counts,
concurrent work and restart margin. Distinguish service connections from
manual database clients. Unlabelled sessions cannot be attributed reliably.
Leave the separate Provider traffic and rollback exercises outside the pilot.

## Current behavior

**December 12 handback.** Backend confirmed the scope below at `717060e`.
Inbound global and burst limits, venue testing, Azure client attribution,
shared counters, database headroom, alerts, browser recovery, rollback and
approval remain open for Provider. [Junes QA enforcement](junes-request-limits-handoff.md#qa-rollout)
applies only to public TV reads. [Frontend QA](watch-guide-integration-handoff.md#qa-preview-and-api-access)
confirmed that public leagues were readable from BattleLedger. The temporary
preview origin received no usable CORS grant.

Reviewed frontend `0f20cf2` and Backend `717060e`. The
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
No application-wide request limit was found. A read-only review of the active
Azure subscription found no visible Front Door, WAF or API Management resource.
This does not establish the deployed API revision or coverage outside that subscription.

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
