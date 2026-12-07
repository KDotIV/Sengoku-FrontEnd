# League read contracts — published standings

Updated December 6, 2026 for Backend's [published standings handoff](../../Sengoku-Backend/docs/frontend-standings-handoff.md). Backend runtime `99e7e06` and rollout record `875f2ba` supersede the batch-six result aggregation and historical [batch-seven proposal](batch-seven-backend-scoring-handoff.md). Frontend cutover is implemented in the working tree based on `4b6351d`, with unit, synthetic browser and read-only QA browser checks passed. QA used a local frontend; deployment and production-origin acceptance remain separate. See [frontend acceptance](league-standings-acceptance.md). Dates, catalogue, schedule and registration retain their accepted contracts.

## Dates and metadata

`GET /api/leagues/GetAvailableLeagues` and `GetLeaguesByLeagueIds?leagueIds=…` return `LeagueByOrgResults`. The API spells the game field `game` and the update field `lastUpdate`. Frontend wire interfaces in `services/league.models.ts` preserve those names; `LeagueService` maps them to display fields.

`startDate` and `endDate` originate from PostgreSQL `date` columns. Keep their literal `YYYY-MM-DD` portion, including when legacy serialization adds a midnight time or offset. `CalendarDatePipe` formats that calendar day using UTC explicitly, so the browser's timezone cannot shift it. Missing, invalid and year-0001 sentinel values display “To be announced.” The backend now preserves null dates and tolerates missing organization/game metadata. Unknown game IDs retain a textual fallback.

`lastUpdate`, schedule `startTime` and `lastUpdated` are instants. Preserve explicit offsets; interpret legacy offset-free timestamp strings as UTC. Render them in the viewer's local timezone. Missing instants never become the Unix epoch or year 1.

## Schedule

`GET /api/leagues/GetLeagueTournamentSchedule?leagueIds=…` returns bracket rows, not parent-event rows. The wire fields are `tournamentLinkId`, `tournamentName`, `urlSlug`, `gameId`, `entrantsNum`, `playerIds`, `viewershipUrls`, `startTime` and `lastUpdated`, with `leagueId` identifying the membership.

The backend now selects `tournament_links.start_time`; it previously selected the parent event start. Null bracket times remain null even when a parent start exists. Optional URLs, timestamps and arrays no longer make the whole response fail. The shared service retains nullable rows and sorts known times ascending, followed by unknown times. Zero entrants remains zero; a missing entrant count is “Unknown.” Only valid Start.gg tournament/event slugs become external links.

The December 6 league-page refinement filters its schedule presentation to rows
whose mapped `startTime` is a valid finite `Date`. Missing, sentinel or invalid
bracket dates are omitted; do not use `lastUpdated`, result timestamps, parent-event
dates or season dates as substitutes. Dated past events remain visible with their
existing Started treatment, and the dated rows keep the service's time order.
This does not alter the schedule wire DTO, shared service's nullable mapping,
registration or authoritative standings. A successful response with no dated rows
shows “No tournaments with announced dates are available for this league yet.”

## Standings

`GET /api/leagues/{leagueId}/standings` returns one coherent committed publication for one positive league ID. It is public, needs no session or CSRF, accepts no `topN`, and never triggers recalculation. `environment.apiUrl` already includes `/api`. **Refresh standings** rereads this GET only; it is not the Admin publication command and promises no recalculation ETA.

The aggregate DTO replaces the retired frontend `LeagueRankingDto` tournament-result path. Missing/malformed members, objects or arrays fail as contract errors rather than becoming successful empty standings. Preserve explicit null, zero, false and signed numeric values. Map only presentation fields: game labels and instant parsing with the shared helpers. Do not sum points, select duplicates, rerank, sort by a derived score or calculate changes in the browser.

| Aggregate field | Display meaning |
| --- | --- |
| `revision`, `calculatedAt` | Server publication metadata. Never increment a revision or invent a time. Parse calculation time as an instant; season dates remain separate calendar days. |
| `freshness` | `current` or `pending`; pending can retain a complete previous publication. |
| `isBaseline` | The first publication is a repair baseline with unavailable previous scores/changes. It does not establish a zero delta. |
| `policy` | Use returned `resultsPerPlayerPerGame`, `version` and competition-ranking semantics for copy. Current backend policy is `best-results-v1`, limit three; do not hardcode that limit. |
| `games[].gameId` | Use the shared catalogue for nonnull IDs, `Game <id>` for unknown positive IDs, and a separate unassigned-game group for null. |
| `games[].players[]` | Preserve server order and the supplied `playerId`, name, rank, current/previous score, change, count and tournament IDs. Competition ranks can tie (`1, 1, 3`). |
| `scoringResultCount`, `countedTournamentIds` | Included scoring results and their returned IDs, not attendance or a request to rescore those tournaments. |
| Per-game `scoreChange` | Change since the preceding committed publication for this game; null is unavailable, zero is a real unchanged score, and negative values are valid. It is not necessarily a daily/latest-tournament change. |
| `lastResultUpdatedAt` | Included result-input time, potentially null; it is not publication time. |
| `leagueTotals` | Explicit `wholeLeague` compatibility sums. Never use these values for a game's rank or change column. |

Publication states must remain distinct:

| Response | UI interpretation |
| --- | --- |
| Null revision/time, pending, empty games/totals | Awaiting the first publication. Do not call this a successfully scored empty league. |
| Committed revision, current, empty games/totals | Successful published empty standings with publication metadata. |
| Committed revision, pending | Show the last complete publication, including a published empty result, with an update-pending message. |
| Baseline publication | Preserve null previous scores/deltas and explain that a previous change is unavailable. |
| Count zero, score zero, rank null | Retained cleared scope; show unranked/cleared and preserve its returned negative change. A genuine zero-point result with count greater than zero remains ranked. |
| 404 | League unavailable/not found, without fallback to legacy result reads. |
| Other HTTP/transport failure or malformed response | Explicit standings error/retry state, separate from successful empty or pending data. |

No-op publication preserves revision, time and deltas. The frontend reread must preserve those returned values too. Any retained client response must belong to the current league and be labeled last known; route changes cannot reveal another league's data.

### Legacy result compatibility

`GET /api/leagues/GetLeaderboardResultsByLeagueId?leagueIds=…&topN=3` remains a backend tournament-result read for compatibility, not an aggregate fallback. Its `gainedPoints` describes one result and its legacy `currentScore` is not an authoritative total. `topN` limits results per player/game (default three, accepted 1–100). The December 6 repository audit found no frontend result-detail consumers, so the unused `queryPlayerRankings` wrapper and its DTOs were removed. The backend endpoint was not changed. The old frontend rules selecting the highest duplicate score/newest row and assigning competition ranks are superseded by the backend publisher.

## Request states and routes

`/leaderboards` shows the catalogue; `/leaderboards/:leagueId` shows details directly, without a duplicate parent catalogue. Registration retains `/leaderboards/:leagueId/register`.

Catalogue, metadata, schedule and standings own separate loading/error/data states. Sections render empty copy only after a successful empty response. A failed schedule does not hide standings; a retry reloads only its section. Requests time out after 20 seconds, explain 429 responses, and retry only on explicit action. Route changes and component destruction cancel pending reads and clear stale data. Invalid IDs and missing leagues have separate states. Tables have labeled scroll regions for narrow screens and keyboard users.

The latest owner layout keeps Schedule above Standings, each spanning the available
page width on desktop and mobile, beneath the compact metadata header. Each panel
has its own fixed-height scrollable content area: Schedule is 280px and Standings
is 500px; at viewport widths of 600px or less, they become 480px and 640px
respectively. The latest sizing is intended to reveal three dated tournaments and
the first five standings rows when available. This takes precedence over fitting
both complete panels into a single 900px-high viewport. Titles and refresh buttons
remain above those regions. Each keyboard-focusable bounded area owns both
vertical and horizontal scrolling, with sticky table headers. Its horizontal
scrollbar stays at the panel bottom rather than requiring users to reach the end
of a long table. Tables retain their accessible labels and focusable regions while
scrolling their enclosing panel; they do not create nested horizontal scroll areas.
This retains access to long schedules, all game groups and player rows without
letting their content make the page grow indefinitely.
Heights do not depend on row counts or viewport-relative units. Loading, errors,
empty and pending-publication content use the same bounded regions.

Publication state, revision and publication time remain visible in a compact,
wrapping metadata line above the rows.
Longer scoring-policy, baseline and per-game-change explanations remain available
behind a native keyboard-operable **Scoring details** disclosure, collapsed
initially so player rows are visible within the bounded panel. Its summary shows
the returned best-result limit and, when applicable, a Baseline marker. Expanding
the disclosure reveals the full explanations and policy version without changing
scores, ranks or the scroll area's height.

## Verification

The historical batch-six checks covered calendar/offset boundaries, DTO mapping, legacy aggregation, cancellation, timeout and route reuse. They do not certify the new aggregate cutover. Backend's `875f2ba` rollout record describes QA baseline publication, storage/API agreement and worker/no-op behavior; that is backend-owner evidence rather than a frontend test rerun.

Frontend acceptance must prove server-field preservation even when a client recomputation would disagree, plus multi-game/unassigned groups, ties, ranked zero/negative values, baseline null versus real zero change, unpublished/published-empty/pending states, cleared rows, null times, no-op metadata, malformed responses, 404/429/503, retry, route cancellation, independent schedule errors and keyboard/mobile table access. Record unit/contracts, synthetic intercepted browser tests, real isolated API tests and QA reads separately.

The real-API local fixture uses disposable leagues `900023` and `900024`; its automatic scoring worker is disabled. An already authorized local Admin/CSRF setup must explicitly publish these fixtures before expecting aggregates, yielding baseline null changes. The existing fixture does not establish authoritative `+12` history. Do not start/reconfigure Backend or point local write/fault suites at QA to satisfy this prerequisite.

QA acceptance uses the new frontend with read-only GETs against a populated league (handoff examples `333404`/`404438`) and published-empty `404590`. Record current deployed revision and responses rather than treating historical row counts as permanent constants. Page load, retry and refresh must never send a publication PUT or legacy fallback. Existing date-only/timezone and schedule behavior remain part of local browser coverage. The [frontend acceptance record](league-standings-acceptance.md) separates completed unit/synthetic/QA-read browser checks from the unavailable isolated fixture run and pending frontend deployment checks.

The earlier, smaller full-width panel refinement passed five synthetic browser
checks and a read-only QA browser check against Provider `45034ae`, including
desktop and mobile scrolling and dated-event filtering. The latest enlargement
passed its targeted synthetic row-visibility check, a fresh read-only QA browser
check and the production build. Three dated tournaments and five standings rows
fit their panels at the default scroll position on desktop and mobile. Previous
unit totals remain historical checks, not reruns for this CSS-only change. See the
acceptance record's separate refinement sections for measurements, build/test
results and evidence limits.
