# Published league standings — frontend acceptance

December 6, 2026 (America/New_York). Frontend implementation is in the working tree
based on `4b6351d`; it is not yet committed or deployed by this record. Contract
authority: Backend [frontend handoff](../../Sengoku-Backend/docs/frontend-standings-handoff.md)
and [scoring specification](../../Sengoku-Backend/docs/league-scoring.md), runtime
`99e7e06`, backend rollout record `875f2ba`.

The 267-test result below is the final standings-task run. The subsequent
[selected-feed change](feed-selected-view.md) passed a combined 282-test full suite
and a new production build; it does not replace the evidence scope recorded here.

## Implementation

- Public `GET /api/leagues/{leagueId}/standings` uses separate aggregate DTOs and
  runtime validation. It preserves server order, scores, ranks, counts, counted
  tournament IDs, previous scores, changes and publication metadata. Only game
  labels and instant formatting are mapped for presentation.
- League details no longer calculates rankings from legacy result rows or sends
  `topN`. The legacy result service/DTO remains compatible for other consumers.
  Per-game change comes from its game row, never whole-league compatibility totals.
- The UI distinguishes awaiting publication, published empty, pending with the
  last committed publication, baseline null changes and cleared unranked scopes.
  Policy copy comes from the publication. Counted IDs are available through a
  disclosure, and narrow tables have keyboard-focusable horizontal scroll regions.
- Refresh/retry only reread GET. Independent schedule errors, 20-second timeout,
  route-change cancellation and component disposal remain intact. No automatic
  publication, legacy fallback, endless polling or Admin recalculation UI was added.

## Initial standings cutover checks

| Check | Observed result | Evidence boundary |
| --- | --- | --- |
| `npm run test:unit` | Final full run: 267 passed | Unit/service/component contracts, including the hardened publication-envelope guard |
| Focused standings service/mapper unit checks | 21 passed | Authoritative field preservation, malformed responses and publication-envelope consistency |
| `npm run test:e2e:standings` | 4 passed | Synthetic intercepted API responses on frontend port 4282 |
| `npx playwright test --config=playwright.standings-qa.config.ts` | 1 passed | Current local frontend through a GET-only proxy on port 4283; actual public QA success responses |
| `npx tsc -p e2e/tsconfig.json` | Passed | Browser-test type checking |
| `npm run build` | Final build passed; initial bundle 475.25 kB, estimated transfer 121.50 kB | Production compilation, not deployment |

The standings browser suite covers authoritative values that intentionally differ
from client-derived expectations, server order, ties, signed/zero scores, game and
unassigned groups, unknown games, baseline versus real zero change, publication
states, cleared rows, null times, no-op metadata stability, counted IDs, malformed
responses, HTTP errors/retry, independent schedule failure, loading, route disposal,
desktop/mobile overflow and keyboard table access. It asserts standings requests
are GET-only, have no scoring query/CSRF header, and never use either legacy scoring
or the Admin publication endpoint. These are synthetic browser checks, not real
Provider/database publication tests.

The production build retains CSS budget warnings. League details is 2.63 kB against
a 2 kB warning threshold and stays below its 4 kB error threshold. Other existing
component warnings also remain; build success does not mean warnings were removed.

## Fresh QA reads and browser acceptance

Public reads made during this frontend task used
`https://sengoku-alexandria-qa.azurewebsites.net/api/leagues/{id}/standings`.

| League | Observed response |
| --- | --- |
| `333404` | Revision 1, current, baseline; one game, 27 player rows, 27 whole-league totals; publication `2026-12-06T21:04:10.281583-05:00` |
| `404590` | Revision 1, current, baseline; empty games/totals; publication `2026-12-06T21:04:10.641467-05:00` |

QA browser acceptance observed Provider revision
`99e7e064cfc6e0981689c5e324e324ea2e3a7b68`. Both leagues returned HTTP 200 on initial
load and **Refresh standings**, with unchanged revision, publication time and data.
League `333404` displayed all 27 Tekken 8 rows with baseline/current state. League
`404590` displayed a successful published-empty baseline. A single injected 503
for the populated league showed a distinct error; explicit retry recovered through
a real successful GET. That failure case is synthetic; success publications came
from the deployed Provider.

Desktop 1440px and mobile 390px/320px checks found no document overflow. The request
record contains only GETs, no scoring query parameters, no legacy ranking reads,
no publication writes and no CSRF requests. The dedicated proxy strips credentials
and allows only the required public reads. Local evidence files (ignored, not
committed) are `tmp/standings-review/qa-published-standings-evidence.json` and
`qa-{leagueId}-{width}.png` in that same directory.

These are current read observations, not permanent fixture counts. Backend's
historical rollout evidence remains separate. The new frontend was served locally
through the GET-only QA proxy; this does not test a deployed frontend build or
production cross-origin CORS/cookie behavior.

## Remaining scope and limits

- Final unit/synthetic reruns, type checking, production build and QA read browser
  acceptance passed. Commit/deployment and deployed-origin acceptance remain
  separate release steps. Temporary frontend verification servers were stopped.
- The isolated fixture backend was unavailable, so
  `npm run test:e2e:local -- e2e/local/league-read-workflow.spec.ts` was not run here.
  No sibling services were started or reconfigured. Its disposable `900023`/`900024`
  leagues require explicit local Admin/CSRF publication because fixture automatic
  refresh is disabled; that fixture setup must not be aimed at QA.
- No QA accounts, results, memberships or publications were mutated. No backend
  implementation/configuration/database changes or backend deployments were made.
  New frontend acceptance does not replay backend correction/removal/race tests.

## Subsequent league panel refinement

After the selected-feed review, the owner requested fixed pixel-height league
panels and omission of events without assigned dates. The working-tree refinement
keeps the compact league heading/season metadata above Schedule and Standings.
The owner's latest direction stacks the data panels at full available width on
every screen size, Schedule first. Schedule's scrollable content is 280px high and
Standings is 500px; at viewport widths up to 600px, they use 480px and 640px
respectively. This latest enlargement is intended to reveal three dated
tournaments and the first five standings rows when available, taking precedence
over fitting both complete panels within one 900px-high viewport. Each content region owns both scroll axes,
with sticky table headers and a horizontal scrollbar available at the panel bottom.
Labeled focusable table regions scroll that ancestor instead of adding nested
horizontal scrollers below a long table. Panel titles and refresh controls remain
outside the scrolling areas. These are fixed CSS pixel heights, not row-count or
viewport-height calculations.

Publication status, revision and time remain visible in a compact wrapping line. A collapsed native
**Best N results · Scoring details** disclosure (with a Baseline marker when
applicable) retains the longer policy, unavailable-baseline-change and per-game
comparison explanations. This keeps initial player rows visible within the bounded
area; keyboard users can expand all contract copy without changing the fixed height.

Only schedule rows whose mapped bracket `startTime` is a valid finite `Date` remain
on this page. Undated/invalid rows are omitted, while valid past dates remain. The
UI does not infer bracket dates from result-update, parent-event or season dates.
The shared schedule DTO/service still preserves nullable data for other consumers;
published ranks, scores, ordering, policy, deltas and request behavior are unchanged.
This presentation request needs no new backend contract or implementation.

### Earlier verification at the initial stacked heights

The following checks verified the preceding 160px/260px desktop and 360px/360px
mobile content heights. They are retained as check-time evidence, not claimed as
reruns or row-visibility acceptance for the latest enlargement.

| Check | Result | Scope |
| --- | --- | --- |
| Full frontend unit suite | 285 passed | Includes the schedule date filter and existing publication behavior |
| Focused league checks after Scoring details refinement | 15 passed | Updated component/service expectations; later changes were CSS-only |
| Synthetic standings browser suite | 5 passed | Initial stacked panels, keyboard scrolling, all publication/request states and date filtering |
| Read-only QA browser suite | 1 passed | Final local frontend against the actual public Provider, with one explicitly injected 503 |
| Browser-test TypeScript check | Passed | `npx tsc -p e2e/tsconfig.json` |
| Production build at this stage | Passed | Initial bundle 475.26 kB; estimated transfer 121.50 kB |

League-details CSS was 3.54 kB, above its 2 kB warning threshold and below the 4 kB
error threshold. Other existing CSS warnings remain. The earlier 267-test standings
and 282-test feed records retain their own check-time scope.

Synthetic evidence exercised 28 dated events while hiding null, invalid-string
and year-0001 timestamp cases. It confirmed 160px/260px content heights at desktop
1920px/1366px and 360px/360px at mobile 390px/320px, with no document overflow and
independent keyboard scrolling. Heights stayed fixed for populated, loading,
published-empty, all-dates-unavailable and 503 states. Contract values, refresh
isolation and stale-response cancellation remained covered.

That QA run observed Provider `45034ae4cdccaa7dbc0b67ef960e82fa1433fb98`.
League `333404` still returned 27 Tekken 8 rows in current revision-one baseline;
`404590` returned its current published-empty baseline. Initial load and Refresh
standings used successful GETs and preserved publication metadata; retry after
the single injected 503 recovered via an actual Provider GET. At 1440×900 the
full-width Schedule card occupied y=254–509 and Standings y=531–886, so both fit
within the viewport. The 1440px/390px/320px QA layouts had no document overflow.
No legacy standings endpoint, scoring write, CSRF request or real mutation occurred.

The ignored [league layout gallery](../tmp/league-layout-review/index.html) keeps
synthetic captures and actual QA-success captures clearly separated, with
`synthetic-evidence.json` and `qa-published-standings-evidence.json` alongside them.
That gallery now reflects the subsequent enlargement below; the earlier geometry
above is retained as historical evidence. This artifact set is distinct from the
initial `tmp/standings-review/` captures.
Temporary frontend verification servers on 4282/4283 were stopped. The new frontend
was served locally through the existing GET-only proxy; no frontend deployment,
production-origin CORS test, backend mutation or new isolated fixture run is claimed.

### Latest enlargement for visible tournament and standings rows

The CSS-only enlargement uses 280px Schedule / 500px Standings content heights
above the mobile breakpoint, and 480px / 640px at viewport widths up to 600px.
The requested acceptance is three dated tournaments and the first five standings
rows visible without scrolling inside their panels when enough data is available.
Page scrolling to reach the taller Standings panel is expected. Fixed heights,
full-width stacking, sticky headers, independent keyboard scrolling and all
contract/date-filtering behavior remain unchanged.

| Check for the enlargement | Result | Scope |
| --- | --- | --- |
| Targeted synthetic browser check | 1 passed (13.9s) | First three dated tournaments and first five standings rows fully inside their panels at scrollTop 0 at 1920px, 1366px, 390px and 320px; fixed loading/empty/error heights and keyboard scrolling retained |
| Fresh read-only QA browser check | 1 passed (13.3s) | Actual Provider rows fit at desktop and mobile widths; GET-only initial load, Refresh and retry |
| Browser-test TypeScript check | Passed | Final `npx tsc -p e2e/tsconfig.json` rerun |
| Production build | Passed | Initial bundle 475.26 kB; estimated transfer 121.57 kB |

League-details CSS is 3.55 kB, above its 2 kB warning threshold and below the 4 kB
error threshold. No unit rerun was performed for this CSS-only adjustment; the
previous full/focused unit counts and five-test synthetic suite are historical
results, not newly run checks.

QA again observed Provider `45034ae` and the 27-row published standings for league
`333404`. With each panel at scrollTop 0, the third schedule row ended at 258.28px
within its 280px desktop body, and the fifth standings row ended at 455.61px within
its 500px body. At 390px viewport width these boundaries were 377.89px / 558.92px;
at 320px they were 377.89px / 595.08px, within the 480px / 640px mobile bodies.
No horizontal document overflow occurred. Initial load, Refresh and retry used
GETs; the retry fault remained explicitly injected rather than a real mutation.
The current gallery contains the enlarged-panel captures. This verifies the new
local frontend against real public QA responses, not a frontend deployment,
production-origin CORS or any backend write workflow. Temporary verification
servers were stopped after the completed checks.
