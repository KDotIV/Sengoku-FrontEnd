# Azure runbook for BattleLedger audience and TV_FGC health

**December 27, 2026 review · AUD-01 and AUD-04 in QA.** Backend maintains
one private TV_FGC health workbook in Alexandria. Use its existing health
panels and four aggregate network metrics. Restrict access to authorized
operators. The browser query below is a synthetic AUD-07 proposal outside
the [service-only MVP](audience-monitoring-plan.md#work-tracker).

## Baseline

**Sunday, December 13, 2026, Eastern time.** BattleLedger had one frontend
on `sengoku-alpha`, with QA services. Site hits, errors and bytes describe
traffic. The 7:33 PM review of `sengoku-frontend-qa` found no `pageViews`,
`customEvents`, `browserTimings` or `requests` rows in the preceding 24 hours.
The Angular client at `06e2141` had no browser analytics SDK. Report audience
as **unavailable** for that period. Historical viewers cannot be reconstructed
by dividing Junes reads by a polling rate.

| Evidence window in UTC, end exclusive | Observation | Interpretation |
| --- | --- | --- |
| Dec 13, 21:25 to Dec 14, 00:25 | [Backend's 180-minute baseline](../../Sengoku-Backend/docs/aud-03-capacity.md) reconciled 2,956 TV reads, 2,945 successes, 11 guide 503s and zero TV 429s. | Peak 49 reads/minute. The model for 600 visible browsers is about 1,620–10,860/minute before synchronized bursts. |
| Dec 13, 21:25–22:00 | 739 TV reads, 10 guide 503s. Three acquisition failures, seven without PostgreSQL timing. | Preserve unknown causes. [Incident evidence](junes-request-limits-handoff.md#incident-evidence-and-ownership) |
| Dec 13, 22:10:49–22:11:15 | Two external paths, two retained entries on one instance | Confirms the tested pair. Idle entries can remain. |
| Dec 13, 22:31:52 to Dec 14, 00:25 | 1,760 reads after API `6000d3a` deployed. One startup 503 at 22:32:10 UTC after 4,282 ms in physical connection setup. Peak 49 reads in a minute. | [Cold and idle recovery](../../Sengoku-Junes/docs/watch-guide-request-limits.md#client-attribution-and-connection-setup) remains open. |
| Dec 13, 22:33 to Dec 14, 00:25 | 1,749/1,749 HTTP 200 | Subset after startup. |
| Dec 14, 00:00–00:25 | 518/518 HTTP 200, p95 about 73 ms, p99 about 178 ms | First 25 minutes of the [TNS opening](watch-guide-sunday-pilot.md#record-results). Includes all TV reads. |

These are overlapping observations. Do not add them together. The local
42,960-read rehearsal, a successful Firefox playback check and a healthy
server interval each answer different questions. Hosted 600 remains open.

## Operator view

Backend verified the saved [Azure Workbook](https://learn.microsoft.com/en-us/azure/azure-monitor/visualize/workbooks-overview)
and ten health queries on December 18. The two historical checks matched
2,956 reads with 11 guide 503s and 518/518 successful opening reads.
The Owner confirmed portal rendering and delivery of one test email after
the initial delivery error was resolved. Portal charts use portal time.
Deployment markers and the intervals in this runbook use UTC.

| Panel | Source | Acceptance |
| --- | --- | --- |
| API health | Existing Junes events, per minute | Reads, 429 count and rate, 503s by cause, other 5xx, p95/p99 and cold starts. |
| Database | Junes checkout, queue and query timings plus [Backend correlation](audience-monitoring-backend-handoff.md) | Distinguish pool wait, new physical connection, server refusal, execution and unknown. Pool windows pending. |
| External TV read addresses | [Junes.NetworkActivity.V1](audience-monitoring-junes-handoff.md), QA | Active, peak, day and week. Show coverage and timestamp. Keep all addresses and identifiers out of the workbook. |
| Browser activity, deferred | Proposed `UserHeartbeat` | No active browser, TV_FGC player, per-channel or audience-history series is collected by the frontend. |

For AUD-01, the observed maximum ingestion delay in the validation sample
was 159.23 seconds. The health queries allow three minutes. Recheck delay,
sampling, coverage and caps before interpreting changes. Withhold missing
or suspect minutes. Keep service-level, dependency and platform counts
separate. Record workbook access and operational contacts privately.

### Network counts

[Backend's December 20 QA verification](../../Sengoku-Backend/docs/tv-fgc-operator-controls.md#december-20-qa-verification)
records the four counts. Compute them from [Junes minute reports](../../Sengoku-Junes/docs/audience-monitoring.md#aud-04-release-december-20)
for one verified API instance. Use the expected UTC minute boundary T
after the reporting delay. Assign each row to the Eastern date containing
T minus one millisecond. A sample ending exactly at Monday midnight
closes Sunday and its week. Use `America/New_York` calendar boundaries
through daylight saving changes.

| Metric | Calculation | Coverage rule |
| --- | --- | --- |
| Active | Distinct external addresses admitted to any public TV read during `[T−5m, T)`. | Require five complete minutes. A complete idle window can report zero. |
| Peak today | Maximum complete five-minute active count attributed to today. | Flag incomplete coverage if any expected windows are missing or invalid. Withhold if none qualify. |
| Day | Independent distinct count since Eastern midnight. | For a positive partial count show the actual observation start. Withhold partial zero. |
| Week | Independent distinct count since Monday at Eastern midnight. | Apply the same partial rule to this period independently. |

Preserve missing, invalid, stale, sampled and overlapping intervals as
unavailable. Date the last good point separately. The service resets its
sets on restart. A fault can invalidate a day or week after rolling counts
recover. Never sum distinct counts across time or replicas. The live Admin
service read expires addresses by actual last activity and has a different
clock. Never submit its response to Azure or use it as a workbook source.

### Operator handoff

The [December 13 inventory](../../Sengoku-Backend/docs/aud-03-capacity.md#azure-workbook-priorities)
predates AUD-01. The Owner email test confirms delivery to that recipient
only. No standing alert rules were added by the check. A backup recipient
was deferred. Annotate deployments and restarts before interpreting trends.

- Count TV demand from final `Http.Request` events for the Junes API role
  with `Junes.Read.*` categories. Exclude pool and network reports. Keep
  [platform, dependency and inbound series](../../Sengoku-Backend/docs/aud-03-capacity.md#separate-service-boundaries)
  separate. The Worker site showed 41 platform 5xx while its 37 final
  application operations had no HTTP statuses. Reconcile probes, restarts
  and timing before attributing impact.
- [Backend pool queries](../../Sengoku-Backend/docs/aud-03-queries.md#backend-pool-windows)
  target `Database.Pool`. [Junes pool queries](../../Sengoku-Junes/docs/audience-monitoring.md#api-infrastructure-panels-aud-03)
  target `Junes.Database.Pool.V1`. These independent, default-off reporters
  need separate evidence of exporter delivery and field coverage on each host.
- The [Junes draft KQL](../../Sengoku-Junes/docs/audience-monitoring.md#draft-kql-for-operations)
  illustrates rolling counts only. Use the deployed workbook for all four
  metrics. Never join network records to browser or account populations.

## Existing health query

Use `sengoku-alexandria-qa` in `Alexandria`. Select a portal time range containing the
whole UTC interval, allowing for ingestion delay. This example uses the
existing [Junes fields](../../Sengoku-Junes/docs/watch-guide-request-limits.md#december-13-traffic-response)
and [final operation semantics](../../Sengoku-Backend/docs/operation-logging.md#package-contract).
Reconcile the grouped totals with the first 25 minutes above. This historical
example omits the saved workbook's coverage guards. Check final markers,
duplicate parts, sampling and caps if counts differ.

```kusto
let startTime = datetime(2026-12-14T00:00:00Z);
let endTime = datetime(2026-12-14T00:25:00Z);
customEvents
| where name == "Sengoku.Operation" and cloud_RoleName == "Sengoku.Junes.Api.QA"
| where tostring(customDimensions.Title) == "Http.Request" and tobool(customDimensions.IsFinal)
| extend D = parse_json(tostring(customDimensions.Data)),
         E = todatetime(customDimensions.EndTime), ms = todouble(customDimensions.DurationMs),
         op = tostring(customDimensions.OperationId)
| where E >= startTime and E < endTime and tostring(D.Category) startswith "Junes.Read."
| summarize arg_max(timestamp, *) by requestKey = iff(isempty(op), itemId, op)
| extend code = toint(D.HttpStatusCode)
| summarize Reads = count(), OK = countif(code == 200), Quota = countif(code == 429),
            Unavailable = countif(code == 503),
            Other5xx = countif(code between (500 .. 599) and code != 503),
            P95ms = percentile(ms, 95), P99ms = percentile(ms, 99) by bin(E, 1m)
| extend QuotaPct = round(100.0 * Quota / Reads, 2)
| order by E asc
```

For interval percentiles, remove `by bin(E, 1m)` and the final sort.
Averaging minute percentiles gives a different result. For failures,
replace the final aggregation, rate and sort with the following. Count
the outer HTTP result once even when several policies apply or requests
share storage work. Keep missing fields as unknown.

```kusto
| where code in (429, 503)
| summarize Responses = count(), MaxAcquireMs = max(todouble(D.PgAcquireMs))
    by bin(E, 1m), code, Policy = tostring(D.ReadLimit),
       Failure = tostring(D.ReadFailure), Checkout = tostring(D.PgOpen)
| order by E asc
```

**Read-only validation, December 14 UTC.** The first query returned 25
minute rows totaling 518 reads and 518 successes. Moving `startTime` to
`2026-12-13T22:31:52Z` returned 1,760 reads, 1,759 HTTP 200s, no 429s and
one 503. The failure query on that interval returned one row at 22:32 UTC
with `ReadLimit=None`, `ReadFailure=acquire-timeout`, `PgOpen=physical`
and `MaxAcquireMs=4282`. No browser data was used.

## Proposed browser query

This query is outside the MVP. Use real data only after separate approval,
AUD-02 and implementation of the
[version 1 browser events](audience-monitoring-plan.md#proposed-frontend-design).
Confirm the browser resource and restrict this chart to real shared-site
events. This draft assumes one elected reporter, unsampled heartbeats and
a valid browser clock. Verify clock skew, out-of-order delivery and latency
in the trial. Treat all client values as untrusted estimates.

```kusto
let currentBrowsers = customEvents
| where timestamp > ago(150s) and timestamp <= now() and name == "UserHeartbeat"
| where tostring(customDimensions.schema) == "1"
    and tostring(customDimensions.environment) == "shared-site"
| extend browser = tostring(customDimensions.browserKey),
         state = tostring(customDimensions.state), surface = tostring(customDimensions.surface),
         game = tolong(customDimensions.gameId), mode = tostring(customDimensions.mode)
| where isnotempty(browser)
| summarize arg_max(timestamp, state, surface, game, mode) by browser
| where state in ("browsing", "standby", "starting", "playing", "paused", "buffering", "blocked", "error")
| extend tv = surface in ("inline", "popout")
| extend playing = tv and state == "playing" and game > 0 and mode in ("live", "replay");
currentBrowsers
| summarize ActiveBrowsers = count(), TvBrowsers = countif(tv),
            Playing = countif(playing), Live = countif(playing and mode == "live"),
            Replay = countif(playing and mode == "replay")
```

For the channel table replace the last summary with
`| where playing | summarize Playing = count() by game, mode`. Group by
the latest state **before** removing inactive browsers or filtering games.
Guard the totals panel separately using source freshness. Kusto `count()`
on empty input can return zero even when telemetry was never enabled.
Do not expose temporary keys, sum per-minute uniques to get daily visitors
or scale up sampled unique counts by a guessed factor.

### Reproducible synthetic check

Prepend this block to the browser query in the same editor. This local
query table shadows `customEvents` without writing events or reading visitor
data. The December 14 UTC test returned **3 active, 2 TV, 1 playing,
0 live, 1 replay**. The channel variant returned only game `43868`.
It exercises a tab handover, a stop and the exact 150-second expiry.
It tests query semantics only. Event delivery and browser behavior remain open.

```kusto
let t = now();
let customEvents = datatable(age:long, key:string, state:string, surface:string, game:long, mode:string) [
    5, "test-1", "browsing", "site", 0, "",
    5, "test-2", "standby", "inline", 0, "",
    10, "test-3", "playing", "inline", 114292, "live",
    4, "test-3", "playing", "popout", 43868, "replay",
    120, "test-4", "playing", "inline", 18, "replay",
    40, "test-4", "inactive", "site", 0, "",
    150, "test-5", "playing", "inline", 49783, "live",
    200, "test-6", "playing", "inline", 18, "replay"]
| project timestamp = t-age*1s, name="UserHeartbeat",
          customDimensions=bag_pack("schema","1","environment","shared-site",
              "browserKey",key,"state",state,"surface",surface,"gameId",game,"mode",mode);
```

## Cost, checks and rollback

- In a future trial with 600 reporting browsers, one heartbeat per minute
  would mean 10 events per second, 36,000 per hour and 144,000 in four hours, plus starts and
  state changes. Measure actual event volume and billable bytes with
  [Azure log columns](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/log-standard-columns).
  Forecast ingestion, retention, workbook queries and alerts against the
  approved budget before expansion. Do not sample presence silently.
- Review [JavaScript SDK configuration](https://learn.microsoft.com/en-us/azure/azure-monitor/app/javascript-sdk-configuration)
  and [IP masking](https://learn.microsoft.com/en-us/azure/azure-monitor/app/ip-collection).
  Inspect all outbound fields, including defaults. Keep ingestion isolated
  from operator query privileges. Never put management or query credentials
  in Angular. No reporter should need a new application API origin.
- Before adding ongoing alerts, confirm an escalation path. Review any 503,
  recurring 429s, prolonged checkout delay, missing telemetry and budget
  risk. Agree on paging thresholds, time windows and a rollback owner
  before release. Exercise notification and recovery with safe test data.
- Follow the [service rollback order](audience-monitoring-backend-handoff.md#admin-network-read)
  if privacy, cost, accuracy or latency checks fail. Retain the existing
  server health panels. Record UTC bounds, build, expected versus observed
  counts, cost, lag and disable result in the [tracker](audience-monitoring-plan.md#work-tracker).
  This runbook authorizes no live traffic generation or quota changes.
