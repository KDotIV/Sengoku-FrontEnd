# Sengoku-Junes handoff for Watch Guide request limits

**December 12, 2026 · P0 · Enforced on Junes QA.** The owner approved
an API-only QA rollout using the original thresholds. Junes verified
`Observe` and switched to `Enforce`. Shared-network risk, database capacity
and production readiness remain open.

- **Frontend** [deployed `0f20cf2`](watch-guide-integration-handoff.md#december-12-deployment-results).
  It shares overlapping public reads, limits repeated interactions to a
  400 ms interval and respects a cooldown in each window.
  The browser cannot enforce an IP quota.
- **Junes** committed the [limiter and handoff](../../Sengoku-Junes/docs/watch-guide-request-limits.md)
  in `3b63bea`. [CI passed](https://github.com/KDotIV/Sengoku-Junes/actions/runs/49061537591).
  The operator confirmed that revision replaced QA API `45712b0`. Check the
  [QA record](../../Sengoku-Junes/infrastructure/api-qa.json) for subsequent changes.
- **Separate scopes.** The [continuous QA run](../../Sengoku-Junes/docs/continuous-programming.md)
  concerns the Worker. Its discovery budget and the
  [Provider proposal](backend-request-limits-handoff.md) are independent.

## What Junes measures

One client IP shares each rolling window across games, queries, tabs, pop-outs
and users. Each matching GET counts once in every applicable window.

| Scope | Measurement threshold | Junes setting |
| --- | ---: | --- |
| Public TV catalogue, guide, live and editions | 100/minute | `RequestLimits__PublicPerMinute` |
| Same four public GETs | 20/second | `RequestLimits__BurstPerSecond` |
| Catalogue including the VIP game picker, plus all guides | 60/minute | `RequestLimits__GuidePerMinute` |

Preflight, health, private VIP operations and unmatched routes are outside
these policies. With eight games the [visible guide](../src/app/components/watch-guide/watch-guide.state.ts)
normally reads one catalogue and eight guides every 30 seconds. The
[pop-out](watch-guide-integration-handoff.md#pop-out-player) reads the catalogue
and one guide at startup, then only that guide. Hidden windows stop polling.

## Isolated results

Junes used Kestrel, controlled time, disposable PostgreSQL, eight games and
one IP. **All 211 reads succeeded in Observe.** Each admitted catalogue or
guide read performed one database operation. The last column counts each
affected read once even when both thresholds were crossed.

| One-minute scenario | Reads | Over 20/s | Over 60 guide/min | Unique over limit |
| --- | ---: | ---: | ---: | ---: |
| One guide, two refreshes | 18 | 0 | 0 | 0 |
| Guide with pop-out startup, refresh and return | 22 | 0 | 0 | 0 |
| Four guides starting two seconds apart | 72 | 0 | 12 | 12 |
| Three simultaneous starts | 27 | 7 | 0 | 7 |
| Four synchronized guides at 0 and 30 seconds | 72 | 32 | 12 | 32 |

No scenario reached 100/minute. Staggering starts removed the burst crossings
but left 12 minute crossings. All 12 minute crossings in the synchronized case
also exceeded the burst limit. Blocking would change later traffic. The
observed peaks of **36/s and 72 guide reads/minute** fit exactly four
synchronized viewers with zero headroom for reconnects, extra windows or
catalogue growth. Production thresholds remain undecided.

### Local enforcement checks

- Independent tests covered the 21st, 61st and 101st requests, separate
  clients, concurrent admissions, window expiry and recovery. Denials return
  an immediate `429` before storage, with zero guide queries, no queue and
  `Cache-Control: no-store`. Denied requests do not extend the wait.
- Both approved origins could read `Retry-After`, rounded up to whole seconds
  for the longest applicable wait. Other origins received no CORS grant.
  Successful guides retain `no-store`, the server clock and the same response
  model. The synthetic sequence covered replay → 429 → live → timed replay
  at +61 seconds → 429 → withdrawal at the same version.
- Two local API processes used one disposable Redis. With a **test** allowance
  of eight catalogue/guide reads, 14 concurrent reads yielded eight successes
  and six 429s. Two live reads filled the shared public allowance of ten.
  Azure counter sharing remains unverified.

## QA rollout

The [QA record](../../Sengoku-Junes/infrastructure/api-qa.json) confirms the
switch to `Enforce` at 10:32 PM EST on December 12. One API instance uses
`Local` counters. The Worker stayed unchanged. The operator recorded no live
quota test or rollback rehearsal.

| Phase | QA evidence |
| --- | --- |
| Observe | 13 planned checks passed. Insights recorded 84 reads with no threshold crossings and two distinct counters during timed checks. |
| Restart | Four 5xx responses occurred in other traffic during the initial startup window. Two admitted requests encountered PostgreSQL errors during the switch to `Enforce`. The catalogue recovered. |
| Enforce, first 79 seconds of monitoring | Both hosts passed readiness and all eight guides passed with unchanged versions. Of 42 reads, 41 succeeded and the intentional unknown-channel check returned 404. The 95th percentile latency was 81.8 ms. |
| [Extended sample through 10:39:50 PM EST](../../Sengoku-Junes/docs/watch-guide-request-limits.md#qa-evidence-and-outstanding-acceptance) | The same window grew to 153 admitted reads, including 149 successes, one intentional 404, one 499 and two guide 500s with PostgreSQL exceptions after startup. There were no 429s or counter failures. The 95th percentile latency was 85.8 ms. |

This sample covers ordinary reads. It cannot establish venue capacity or
actual browser behavior after a denied request. See the
[preview and BattleLedger comparison](watch-guide-integration-handoff.md#qa-preview-and-api-access).

## Remaining verification

The QA rollout decision is recorded above. Track each check independently
and distinguish operator reports, isolated tests and actual browser results.

- [ ] **Junes and Azure operations — identify the client.** Confirm the trusted
  proxy hops and normalized peer seen through App Service, direct access and
  any edge. Verify different public IPs receive independent allowances and
  clients behind one public IP share one. Ignore arbitrary forwarded addresses. The QA
  inventory showed a single instance and an allow-all main-site rule. No shared
  Redis, Front Door or API Management was visible in the inspected subscription.
- [ ] **Junes — verify counter behavior.** Monitor bounded local capacity
  and the reset on restart. Before scale-out verify a shared store
  with consistent limits, mode and key material across replicas, expiry and
  no silent eviction. Rehearse missing peer, exhausted capacity and store
  outage in isolation. `Observe` records an unavailable decision and permits
  the read. `Enforce` returns an uncached `503` before storage.
- [ ] **Junes and operations — verify capacity and alerts.** Confirm export
  of `Junes.Api.PublicReads` and delivery of alerts. PostgreSQL reached 39
  active connections. Investigate startup and later guide failures. The
  cause is unconfirmed. Junes found no enabled directly scoped metric alerts
  on the three checked resources. Broader coverage remains unknown.
  Track crossings by policy and route, unavailable decisions, actual 429s and
  5xx separately. Correlate latency and in-flight reads with database pool
  usage, waits and timeouts. The [Worker rollout](../../Sengoku-Junes/docs/worker-azure-deployment.md#vip-discovery-rollout)
  recorded one inspection connection refused at the shared PostgreSQL limit.
  The next read succeeded. Verify headroom during normal programming.
  Exclude IPs, counter keys, query values and credentials.
- [ ] **Owner and Junes — choose limits.** Compare normal viewing with shared
  venues, staggered and synchronized starts, 30-second polls, channel changes,
  reconnects, visibility changes, transitions, VIP picker and pop-out return.
  Use passive measurements and controlled simulations. Agree on acceptable
  impact, headroom, alert thresholds and a review trigger as the catalogue grows.
  Repeat the isolated scenarios at the candidate limits before sign-off.
- [ ] **Frontend and Junes — verify recovery.** Complete the
  [browser checks](watch-guide-integration-handoff.md#rate-limit-browser-checks)
  against an authorized controlled deployment. `Observe` alone cannot produce
  policy 429s. Record real provider takeover and timed return separately
  during approved programming. Never induce failures during a tournament.
- [ ] **Owner and operations — verify rollback.** Record effective thresholds,
  operator, alert and rollback triggers, and the mode decision. Rehearse switching
  all instances to `RequestLimits__Mode=Observe` to stop blocking or `Disabled`
  to bypass counters. Verify readiness, normal reads and fresh guide recovery
  after rollback. Keep Worker settings unchanged.

Return the API revision, effective mode, instance count, evidence by origin,
aggregate measurements and outstanding issues to [MVP priorities](mvp-priorities.md#request-limits-and-monitoring).
For the P1 [Azure WAF review](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-rate-limit),
compare cost and coverage with observed traffic. If an edge is added, verify
origin restrictions, CORS and retry behavior there and retain the one-second
API burst check.
