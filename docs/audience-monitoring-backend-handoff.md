# Sengoku-Backend handoff for audience monitoring

**December 27, 2026 review · QA monitoring and hosted capacity are separate.**
Backend owns the existing [private workbook](audience-monitoring-azure.md#operator-view)
and the Provider access check. Junes owns admitted TV network activity.
The owner excluded Frontend changes from this MVP. Keep the future browser
estimate and optional analytics UI in the [tracker](audience-monitoring-plan.md#work-tracker).

## Admin network read

Backend's [December 20 QA receipt](../../Sengoku-Backend/docs/tv-fgc-operator-controls.md#december-20-qa-verification)
records AUD-04 activation after the PR #46 snapshot at `53f0676`. Provider
enabled access after the first complete Junes five-minute sample. Signed-out
access returned 401 with `no-store`. Junes verified a signed-in Admin read
and logout. Provider confirmed that read at 14:54:51 UTC. The earlier
PR #45 status check covered the schedule controls independently.

- The [service contract](../../Sengoku-Backend/docs/tv-fgc-operator-controls.md#live-network-read)
  requires the exact `https://battleledger.io` origin and current Admin
  session for `GET /api/admin/junes/operations/active-networks`. Only
  Provider contacts the internal gateway. The read has its own switch,
  takes no query or body and cannot modify schedules or renew activity.
  [Angular schedule operations](../src/app/services/tv-operations.service.ts)
  do not fetch this list.
- Keep successful responses transient. Discard expired entries and clear on
  access loss. Use no-store on both hops. Never log, save, export, capture
  or forward the contents to telemetry or dashboards. Keep audit evidence
  limited to access and outcome. Infrastructure access logs have separate
  retention and access policies.
- Treat errors and warm-up as unavailable. Only a successful, complete
  empty response means zero. The [isolated rehearsal](../../Sengoku-Backend/docs/tv-fgc-operator-controls.md#december-20-local-verification)
  verified a warm-up 503 and later an empty 200 on loopback. Nonempty,
  malformed and expired rows were tested with synthetic inputs.
- To suspend access, disable the Provider network read first. Coordinate
  with Junes to stop retaining the [live list](audience-monitoring-junes-handoff.md#live-list)
  separately from the aggregate feed. Keep existing scheduling controls intact.

## P0 — correlate service health

Use the same half-open UTC windows as the [Junes incidents](junes-request-limits-handoff.md#incident-evidence-and-ownership).
Junes owns HTTP latency, quota, checkout and queue diagnostics. Backend and
operations own the shared database comparison.

### Evidence received

- [x] Backend reconciled [180 UTC minutes](../../Sengoku-Backend/docs/aud-03-capacity.md)
  from December 13 at 21:25 to December 14 at 00:25, end exclusive.
  The [historical queries](../../Sengoku-Backend/docs/aud-03-queries.md)
  found 2,956 TV reads, 2,945 successes, 11 guide 503s and zero TV 429s.
  Three early acquisitions failed for unresolved reasons and seven reads
  lack PostgreSQL timing. Only the separate 22:32:10 startup failure is a
  confirmed physical connection timeout. None of the eight minutes with
  a server connection failure coincided with a guide failure.
- [x] Backend separated service and platform counts. Provider Session
  showed no 429 or 5xx. Dispatcher recorded 400 outbound Start.gg 429s
  in 4,837 attempts. Older driver status reporting can undercount failed
  commands. Platform 5xx and application failures have different coverage.
- [x] Backend reported [PR #33](https://github.com/KDotIV/Sengoku-Backend/pull/33)
  merged at `f790c5e`. Both QA hosts were ready at 01:44:30 UTC December 14.
  Published libraries and the fresh sanitized Junes 015 snapshot were
  verified at 01:49:54 UTC. [Backend's pool monitor](../../Sengoku-Backend/docs/aud-03-capacity.md#backend-p0-implementation)
  shipped disabled. The driver error
  classification fix applies independently to new exports.
  The [pool queries](../../Sengoku-Backend/docs/aud-03-queries.md#backend-pool-windows)
  passed local syntax and type checks only. No limit changed.

### Open gates

- [ ] Reconcile each host's actual pool occupancy with server headroom.
  The historical peak was 32 sessions against 35 ordinary slots. A margin
  of three is a planning comparison. At baseline each Backend main pool
  permitted 100 connections and other pools could overlap. Recheck actual
  limits and overlap before using the [proposed combined Backend budget](../../Sengoku-Backend/docs/aud-03-capacity.md#connection-budget)
  of 12. Preserve Junes API 4 and Worker 3 + 3 during comparisons.
- [ ] After approval, review shared margin and validate one host at a time
  outside live handoffs. Check deployment overlap, scheduled work, real
  idle pruning, cold starts, missing windows and rollback. The longest
  observed public completion gap after startup was only 52.021 seconds.
- [ ] Before an approved capacity exercise, agree on the time window, known
  simultaneous browser count, shared versus independent networks, expected
  traffic, stop conditions and rollback owner. Include synchronized starts,
  staggered refresh, reconnect and program changes. Keep the API pool cap
  of four unless the service owners separately approve a change.
- [ ] Return aggregate evidence per UTC window, resource and revision.
  Include any missing observations and distinguish hosted results from the
  [isolated rehearsal](../../Sengoku-Junes/docs/watch-guide-request-limits.md#december-13-traffic-response).

[PostgreSQL activity statistics](https://www.postgresql.org/docs/current/monitoring-stats.html)
describe database connections and work. Pooling, jobs and multiple services
break any one-to-one relationship with viewers. Keep browser heartbeats out
of PostgreSQL and avoid a database read per visitor or dashboard refresh.
Junes owns the [external network count](audience-monitoring-junes-handoff.md).

## P1 — account breakdown

Deferred beyond this MVP. After approval of anonymous reporting and aggregate fields,
Frontend can read existing [UserService](../src/app/services/user.service.ts)
state without an additional session request. Use `unknown` before initialization,
on a session error and in a standalone pop-out without session state. Use
`guest` after a confirmed anonymous result and `signed-in` only for a valid
account. Handle sign-out and account changes immediately. Never export
account IDs, privileges, email, gamerTags, tokens, IPs or cookies.

This breakdown estimates reporting browsers. If unique accounts across
devices are later required, Backend must first define the purpose, trusted
server signal, deduplication window, retention, deletion and access controls.
Ordinary authenticated API activity misses a viewer watching anonymously
through Junes. Keep it separate from confirmed media playback.

## Optional admin view

**P2, deferred.** If the workbook is insufficient, review the following
before designing an in-app audience aggregates contract. No such contract
has been approved. The live address read is outside this design.

- [ ] Restrict access server-side to `sengoku_admin`. Use existing session
  handling. Keep Azure query privileges on the server. Apply least privilege,
  bounded refresh, caching and low-count suppression to approved aggregates.
- [ ] Define measurement windows, timestamps, freshness, environment,
  completeness and unavailable states. Exclude individual event rows and
  identifiers. Distinguish a complete zero from stale or partial results.
- [ ] Frontend should gate the navigation and reads with `isAdmin`, discard
  stale responses on account or privilege changes, and clear protected
  information on denial. Preserve existing CSRF handling for any later
  authorized writes. An initial display should be read-only.
- [ ] Test anonymous and non-admin denial, authorized read, sign-out during
  a request, permission loss and reporting outages. Verify no impact on
  playback, sign-in or ordinary API traffic. Return the approved contract,
  privacy review, test results and independent disable procedure before
  frontend integration.
