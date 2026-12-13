# Sengoku-Junes handoff for Watch Guide request limits

December 12, 2026 · Frontend to Junes API and Azure owners · **P0 proposal**

Protect anonymous Watch Guide reads before they reach PostgreSQL. Start in
observation mode because **four viewers sharing tournament Wi-Fi can exceed
the proposed minute limit through normal use**. This handoff requests a
policy decision and isolated tests. It makes no deployment or Worker changes.

## Evidence and traffic

- Frontend `e3b9976` calls Junes directly through the [anonymous guide service](../src/app/services/watch-guide.service.ts).
  The [Provider limits](backend-request-limits-handoff.md) operate separately.
- Junes `f9599ae` and the [documented QA API](../../Sengoku-Junes/docs/worker-azure-deployment.md)
  `45712b0` have the same [API startup](../../Sengoku-Junes/src/Junes.Api/ApiHost.cs).
  It configures GET CORS and a request body size cap. Neither limits request
  frequency. No inbound rate limiter or CORS exposure for `Retry-After` was
  found there. Each [guide read](../../Sengoku-Junes/src/Junes.Infrastructure/PostgresReplayStore.cs)
  queries PostgreSQL. The [continuous QA run](../../Sengoku-Junes/docs/continuous-programming.md)
  uses the same public contract. Worker discovery budgets are separate.
- The December 12 read-only Azure review found no visible Front Door, WAF
  or API Management resource in the active subscription. Coverage outside
  that subscription remains unverified.
- With eight games, the [visible guide](../src/app/components/watch-guide/watch-guide.state.ts)
  reads the catalogue and eight guides approximately every 30 seconds, about
  18 reads per minute. A [pop-out](watch-guide-integration-handoff.md#pop-out-player)
  checks the catalogue and selected guide at startup, then reads just that
  guide every 30 seconds. Both windows poll while visible. Hidden windows
  stop. Returning, reconnecting, switching replays, transitions and retries
  can add reads. Player media comes from the video provider.

## Proposed initial limits

| Scope per client IP, across Junes API instances | Requests | Window |
| --- | ---: | ---: |
| All public Junes API routes combined | 100 | 60,000 ms |
| Burst across the same routes | 20 | 1,000 ms |
| Catalogue and all channel guide GETs combined | 60 | 60,000 ms |

Count a guide request once toward each applicable policy. Include the VIP
game picker's public catalogue reads. Keep health probes and private gateway
operations under separate controls. Confirm scope with the API owner. Search
limits belong to Provider. Frontend deduplication and 400 ms interaction
throttling can reduce duplicate work but cannot enforce a visitor quota.

Four full guides generate about 72 reads per minute. Three simultaneous
starts can issue 27 reads in a second. Measure shared-IP traffic and tune both
thresholds before blocking. Retest as the catalogue grows.

## Requested API behavior

- Identify the client through trusted ingress only. Document the proxy chain,
  direct-host protection and how limits apply across replicas. [ASP.NET Core
  counters are per instance](https://learn.microsoft.com/en-us/aspnet/core/performance/rate-limit?view=aspnetcore-10.0#rate-limiting-with-multiple-app-instances).
- Reject excess requests before database work with HTTP 429, no queue and
  [`Retry-After`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After)
  in seconds rounded up until all applicable limits permit another request. Keep
  exact-origin CORS on rejections and [expose the response header](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Expose-Headers)
  with `Access-Control-Expose-Headers: Retry-After` so browser clients can wait.
  Preserve anonymous GETs and the current response models.
- Keep [guide freshness](../../Sengoku-Junes/docs/watch-guide-replay-handoff.md#public-guide-read)
  and `Cache-Control: no-store`. A rejected guide read must never masquerade as
  an empty channel. Stop unavailable or expired playback, respect the retry
  delay and fetch a fresh selection before resuming. Verify live takeover,
  timed return and same-version withdrawals after recovery.

## Acceptance and rollout

1. In isolated tests, verify each limit independently, including the first
   rejection, recovery after the window, separate IPs, shared IPs, multiple
   replicas and zero guide queries on rejection. Test both approved browser
   origins for readable 429 responses. Preserve denial for other origins.
2. Measure would-be rejections for shared venues, normal polling, synchronized
   transitions and pop-out return. Track aggregate counts by route and policy,
   latency, database pressure, 429s and 5xx errors. Exclude client identifiers
   and credentials. Agree on alerts, rollback and thresholds before enforcement.
3. **P1 Azure review.** Compare observed traffic and cost with Front Door WAF
   coverage for the API origin. [Front Door limits](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-rate-limit)
   count per edge location over one or five minutes. Retain a separate
   one-second burst control. Verify what response the browser receives when
   the edge rejects a request.
4. Return the accepted scopes, thresholds, API revision, test evidence and
   rollout status to Frontend. Separate isolated results from deployed checks.
   No live load tests or programming changes are requested.
