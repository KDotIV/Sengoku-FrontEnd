# Junes handoff for TV_FGC network activity

**December 27, 2026 review · AUD-04 enabled in QA on December 20.**
Use the [Junes release contract](../../Sengoku-Junes/docs/audience-monitoring.md#aud-04-release-december-20)
with [Backend's QA verification](../../Sengoku-Backend/docs/tv-fgc-operator-controls.md#december-20-qa-verification).
The service-only MVP combines aggregate network counts in Azure with
an independent, on-demand Admin service read. It adds no Angular UI,
browser tracking, public calls or changes to playback. The optional
AUD-03 pool reporter has a separate switch and acceptance path.

## Measurement limits

The [December 13 QA check](junes-request-limits-handoff.md) distinguished two
external IPv4 paths on one instance. That verifies the tested pair only.
`ReadBuckets` includes idle entries, `Created` records allocation and
`PeerClass` records a category. None measures recent unique clients.
One venue can share an address and quota. A changing address can count twice.
Probes and the VIP game picker also read public TV routes. These totals cannot
establish site visitors, active playback or hosted capacity for 600 viewers.

People who only use Home, BracketRunner or other pages may never contact
Junes. If site-wide network counts are needed later, ask operations to
assess aggregate reporting at the frontend ingress, including coverage,
privacy and incremental cost. Do not add an IP lookup to each browser or
combine Junes and Provider totals as if their audiences were disjoint.

## Workbook contract

- At each UTC minute boundary T, report the distinct external addresses with
  at least one admitted public TV GET in the five complete minutes `[T−5m, T)`.
  Deduplicate across catalogue, guide, schedule, live and editions. Include
  admitted requests that later fail. Exclude rejected-only callers,
  internal and loopback peers, health checks, preflights and private routes.
  A missing peer on an admitted read invalidates the minute.
- Reuse the host-resolved peer and IPv4 mapping in `ClientKeys` at the
  public read middleware. Ignore caller-supplied address headers. Junes
  holds opaque keys in bounded memory for rolling, daily and weekly sets.
  No addresses, keys or client labels go to Application Insights.
- Use the [private minute event](../../Sengoku-Junes/docs/audience-monitoring.md#private-workbook-contract)
  `Junes.NetworkActivity.V1` for one verified API instance and collector
  lifetime (`RunStartUnixMs`). Read the expected `WindowEndUnixMs` after
  allowing for ingestion delay. Display `ActivePeerCount` only when
  `WindowState` is `complete` and `CoveredMinutes` is five. Withhold
  missing, stale, overlapping, sampled or incomplete rolling observations.
- For [today's peak, daily and weekly counts](audience-monitoring-azure.md#network-counts)
  use the Eastern calendar period containing T minus one millisecond.
  Take the maximum complete rolling count for peak. Use the independent
  `DayPeerCount` and `WeekPeerCount` for periods starting at local midnight
  and Monday midnight. After a restart show positive partial day or week
  counts with their observation start. Withhold partial zero and invalid
  periods. Never sum distinct counts across time or instances or join
  them to browser records.
- Alongside it, use existing `Junes.Read.*` HTTP operations for attempts,
  429 count and share of attempts, and 503s by cause. Use `ReadLimit` for
  policy and `ReadFailure` for storage or queue diagnosis. Count a request
  hitting multiple policies once. Preserve unknown causes. See the
  [Junes limits and diagnostics](../../Sengoku-Junes/docs/watch-guide-request-limits.md#client-attribution-and-connection-setup).
- Keep collection independent of admission and playback. Bound memory and
  reporting time. Add no browser requests, database work or per-request
  remote calls. Apply the [QA coverage check](../../Sengoku-Junes/docs/audience-monitoring.md#qa-coverage-check)
  before and after deployments or topology changes. Require trusted
  ingress, one API instance and verified shared storage. Loss of coverage
  suppresses exports and the live list. Recovery starts a fresh lifetime.
  Reserve zero for a complete idle observation.

## Live list

The [Provider Admin read](audience-monitoring-backend-handoff.md#admin-network-read)
uses a distinct Junes [in-memory list](../../Sengoku-Junes/docs/audience-monitoring.md#admin-read).
Entries expire 300 seconds after their last admitted read. Rejections and
Admin lookups never renew them. Expiry runs during idle periods and before
each read. The list follows actual request times, so its length may differ
from delayed five-minute workbook counts. There is no historical lookup.

Limit the response to 2,048 rows and 256 KiB. Withhold incomplete data.
Never truncate a result. Require five minutes of warm-up after
restart or coverage loss. Disable the Provider read before stopping the
list in Junes. Network counts can remain enabled independently. Never
copy raw responses to logs, evidence, exports or dashboards.

## Acceptance and remaining checks

- [x] [Junes local checks](../../Sengoku-Junes/docs/audience-monitoring.md#local-evidence--december-13-eastern)
  covered route and address handling, incomplete startup, admission,
  expiry, overflow, clock faults and a failing sink. Controlled time verified
  exact rolling counts of 600 and 50,000 peers. Idle pruning and reopening passed
  locally with a shortened idle policy.
- [x] Junes reported 42,960 successful HTTP reads in each of two isolated
  600-peer rehearsals with both reporters off and on. Each run was shorter
  than five minutes and preceded final refinements. Four synchronized
  guides on a shared quota still crossed 32 of 72 reads in observation.
- [x] The [December 20 local checks](../../Sengoku-Junes/docs/audience-monitoring.md#local-verification-on-december-20)
  covered both DST Sundays, Monday rollover, repeated peers, restarts,
  expiry, denial and redaction. A separate 600-peer rehearsal completed
  16,560 loopback reads. No hosted load was generated by those tests.
- [x] After Backend PR #46, the single QA API delivered a complete
  five-minute sample. Provider then enabled its separate Admin route.
  Backend recorded one authenticated read at 14:54:51 UTC on December 20.
  The private workbook reports four aggregate counts.
- [ ] Revalidate coverage after changes, including restart gaps, overlap,
  missing reports, idle zero and expiry. Check current and prior points
  independently. Preserve quota accounting and live ownership.
- [ ] Review field exclusions, latency, memory, ingestion volume, sampling,
  retention, operator access and independent rollback before expansion.
- [ ] After approval, compare a bounded two-network QA check with the
  aggregate and any background traffic. Return the build, UTC windows,
  instance scope, chart/query, observed counts and limitations. Keep
  [capacity validation](mvp-priorities.md#p0--release-gates-for-tv_fgc) separate.
