# Sengoku-Junes handoff for TV_FGC request limits

## December 27, 2026 review

**Hosted capacity for 600 viewers and shared venue reliability remain open.**
The [three-hour QA baseline](../../Sengoku-Backend/docs/aud-03-capacity.md)
peaked at 49 reads in one minute. The eight-game model for 600 visible
browsers estimates 1,620–10,860 reads per minute depending on visible rows.
An approved representative run or observed peak needs independently known
concurrency, a mix of shared and independent addresses, and measurements
through restarts, reconnects and programming transitions.

- Both [viewers](../src/app/services/watch-guide.service.ts) request
  `/guide?missedStart=1&corrections=2` in the existing polling cycle. The
  same IP budget applies across query variants, tabs and pop-outs.
  The [Junes reader](../../Sengoku-Junes/docs/watch-guide-request-limits.md#earlier-observations)
  groups identical overlapping requests before the storage snapshot.
  Each admitted HTTP request still counts toward the quota. A later read
  needs a fresh snapshot even at the same guide version.
- [AUD-04 reached QA on December 20](../../Sengoku-Backend/docs/tv-fgc-operator-controls.md#december-20-qa-verification).
  The private workbook reports aggregate activity across admitted public
  TV reads. Junes expires entries in the separate Admin-only service list
  after five minutes of inactivity. Neither viewer nor the Admin UI
  queries this list. Keep [network counts](audience-monitoring-junes-handoff.md),
  quota buckets, browser sessions and actual playback separate.

## December 13 P0 mitigation for 600 expected viewers

**Two independent networks verified. Hosted capacity remains open.** On
Junes QA at 22:10:49.933 and 22:10:51.802 UTC, the workstation and an
Azure client each received catalogue HTTP 200 on one instance. Application
Insights showed one new external IPv4 counter, growing from one to two,
with two still retained at 22:11:14.465. No client address or header was
supplied or exported. This checks those two paths only. The counter
total includes idle entries and does not measure viewers.

### Incident evidence and ownership

The [Azure baseline](audience-monitoring-azure.md#baseline) covers
December 13 at 21:25 to December 14 at 00:25 UTC, end exclusive.
Of 2,956 final public TV reads, 2,945 returned 200 and **11 guide
requests returned 503**. There were zero 429s in that interval. The
[earlier opening](#opening-baseline) falls outside these totals.

- **21:25–22:00 UTC.** Of 739 reads, 729 returned 200. The ten 503s at
  21:34 and 21:57:59–21:58:03 included three acquisition failures
  (up to 6,716 ms) and seven without PostgreSQL timing. Their exact causes
  remain unresolved. The next 225 reads observed from 22:00 to 22:12
  all returned 200.
- **22:32:10 UTC.** The [API `6000d3a` rollout](../../Sengoku-Junes/docs/watch-guide-request-limits.md#client-attribution-and-connection-setup)
  recorded the remaining 503. Two physical connection attempts took
  4,282 ms in total before any SQL executed. Only a confirmed physical
  timeout before the guide command permits one sequential replacement
  checkout within the remaining budget. The guide queue allows 4.5 seconds.
- **22:33–00:25 UTC.** All 1,749 reads returned 200. The longest gap
  between public completions was 52.021 seconds. [Backend](../../Sengoku-Backend/docs/aud-03-capacity.md#what-happened-on-the-guide)
  could not establish idle connector pruning from this sample.
  None of the 11 guide failures coincided with a minute reporting
  PostgreSQL server connection failures.

For subsequent failures, Junes should compare `ReadLimit`, `ReadFailure`
and `PgOpen` on final `Junes.Read.*` HTTP operations. A missing database
timing alone cannot identify a queue timeout. Backend owns the
[shared connection budget](../../Sengoku-Backend/docs/aud-03-capacity.md#connection-budget)
review with Junes. Frontend should verify fresh guide recovery after
backoff, including stopping expired playback during an outage.

Junes reported **42,960 successful isolated HTTP reads** with 600 synthetic
peers, five 30-second refresh waves (two staggered, three synchronized),
the four-connection pool and enforcement enabled. Same-version live,
standby and return passed. These were loopback clients and a disposable
database. Each [refresh wave](../../Sengoku-Junes/docs/watch-guide-request-limits.md#earlier-observations)
of 5,280 requests required 5,096–5,280 database reads when staggered
and just 32–45 when synchronized. Include both patterns in capacity
checks. No public load test was run.

### Viewer behavior

The first eligible live channel can start as soon as earlier games and
the saved choice are resolved. Visible and selected rows keep their normal
polls. When two guides are pending, further background discovery waits.
Explicit tunes, the selected game and its programming boundaries retain
priority. A short tab return uses the original two-minute catalogue
deadline and reads the selected guide again. Pop-outs revalidate their
catalogue. Missing weeks and guides share one automatic catalogue check
per 30 seconds.

With eight visible games, intercepted guide 503s and healthy weekly
listings, local Chrome measured 18 guide reads in the first minute
instead of the previous retry schedule's 32. The selected game retried
after 5, 10 and 20 seconds. Background games waited at least 30 seconds
between automatic retries. The catalogue and eight listings brought
the measured total to 27. Fresh tune requests still honor `Retry-After`.
This change reduces demand during failures. It cannot repair database
connections or give separate allowances to people sharing one public IP.

### Opening baseline

During the QA opening Junes recorded nine 429s through 21:00:34 UTC.
At 20:59:36 UTC the deployed browser received a 429 on the first weekly
schedule after nine successful reads, with a readable 18-second `Retry-After`.
Junes separately reported three guide 503s during database connection
acquisition at 21:02:31 UTC. A fresh visit at 21:02:45 UTC passed 17/17
reads. Recovery within the original session remains unverified.

Frontend `c070d1c` staggered the initial eight guides, then refreshed
only the selected game and visible rows. It reuses valid weekly schedules
on resume and rechecks playback from a fresh guide. With only the selected
row active, a local production build with intercepted responses made **10
reads on entry** (catalogue, eight guides, one week) and **two on resume**
(catalogue and selected guide). The previous cold start made 17 reads.

With all eight rows active, allow 17 startup reads and 25 total in the first
minute, assuming no interactions, failures, transitions or rollover. At
600 continuously visible viewers, 30-second guide polls, a 120-second
catalogue and five-minute weekly validity imply about **181 requests/s**
with all rows active, or **27 requests/s** with only one active row per
viewer. These steady averages exclude synchronized starts and retries.
Three viewers opening the full grid together can demand 75 reads in
one minute against 60 on one public IP. Shared venue capacity remains open.

Junes should correlate quota reasons and aggregate bucket creation with
trusted ingress checks for separate public IPs and shared networks. Check
database acquisition waits and execution time with Backend independently.
The default 10,000-client counter cap returns 503 on exhaustion. Increasing
it alone cannot resolve a per-IP 429.

## December 12 rollout baseline

**December 12, 2026 · P0 · Enforced on Junes QA.** The owner approved
an API-only QA rollout using the original thresholds. Junes verified
`Observe` and switched to `Enforce`. Shared-network risk, database capacity
and production readiness remain open.

- **Frontend** [deployed `3767261`](watch-guide-integration-handoff.md#december-12-pilot-baseline)
  with the request controls from `0f20cf2`.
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
and users. In `Observe`, each matching attempt counts once per applicable
window. In `Enforce`, only admitted requests consume the allowance.

| Scope | Measurement threshold | Junes setting |
| --- | ---: | --- |
| Public TV catalogue, guide, schedule, live and editions | 100/minute | `RequestLimits__PublicPerMinute` |
| Same five public GETs | 20/second | `RequestLimits__BurstPerSecond` |
| Catalogue including the VIP game picker, guides and schedules | 60/minute | `RequestLimits__GuidePerMinute` |

Preflight, health, private VIP and operator calls and unmatched routes are
outside these policies. The December 12 [visible guide](../src/app/components/watch-guide/watch-guide.state.ts)
read one catalogue and eight guides every 30 seconds. The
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
  On December 27 Junes repeated the two-process test locally, including
  expiry and burst recovery. All 80 reported checks passed with no skips.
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

## Sunday database readiness

The [Junes investigation](../../Sengoku-Junes/docs/watch-guide-request-limits.md#postgresql-connection-investigation)
at `9347c5b` confirms PostgreSQL has
**35 ordinary slots** after subtracting 10 superuser and five other reserved
slots from 50. The observed peak of 39 includes privileged, platform and
idle sessions. It cannot establish how many ordinary slots were free.

The API admitted the requests that later failed. Connection pressure is plausible.
QA telemetry lacked the database error code and acquisition timing needed
to establish the cause. The 281 public reads from 10:35 PM EST until the
database client disconnected had already succeeded. At 10:52 PM there were
23 visible sessions excluding the probe. In the sample from 10:50:40
to 10:52:52 PM all 53 reads returned 200, with 95th percentile latency of
10.3 ms. These observations cover ordinary traffic only.

The [preflight report](../../Sengoku-Junes/docs/watch-guide-request-limits.md#before-the-december-13-preflight)
confirms QA reduced the API pool from ten to four with enforcement active.
The two Worker pools later moved to three each. Allow for all ten Junes
connections alongside Backend demand, operator sessions, jobs and restart
overlap. Recheck actual pool use and readiness before any change.

Junes `9347c5b` added [uncached 503 responses](../../Sengoku-Junes/docs/watch-guide-request-limits.md#postgresql-diagnostics-and-recovery)
for temporary database connection failures. Separate those failures from
counter and queue outages. A 503 requires read backoff and a fresh guide.
Only a 429 starts the quota cooldown. Never retry a publication to repair
a failed read.

## Remaining verification

The QA rollout decision is recorded above. Track each check independently
and distinguish operator reports, isolated tests and actual browser results.

- [ ] **Junes and Azure operations — verify ingress beyond the tested pair.**
  Confirm trusted proxy hops and normalized peers through App Service,
  direct access and any edge. Check independent allowances and clients
  sharing one public IP at a venue. Ignore arbitrary forwarded addresses.
  Preserve [single-instance AUD-04 coverage](../../Sengoku-Junes/docs/audience-monitoring.md#qa-coverage-check)
  or disable the affected measurement before changing topology.
- [ ] **Junes — verify counter behavior.** Monitor bounded local capacity
  and the reset on restart. Before scale-out verify a shared store
  with consistent limits, mode and key material across replicas, expiry and
  no silent eviction. Rehearse missing peer, exhausted capacity and store
  outage in isolation. `Observe` records an unavailable decision and permits
  the read. `Enforce` returns an uncached `503` before storage.
- [ ] **Junes and operations — verify capacity and alerts.** The private
  [health workbook](audience-monitoring-azure.md) uses exported final HTTP
  events. One owner test email passed. Confirm raw `Junes.Api.PublicReads`
  meter export and ongoing alert rules, recipients and delivery separately.
  Recheck cold startup and idle reopen with measured pool state.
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
  policy 429s. Check the [missed-start rules](watch-guide-missed-start.md)
  on both viewers. Preserve the pinned owner during breaks and verify
  a backup takeover and original reclaim within the same airing separately.
  Never induce failures during a tournament.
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
