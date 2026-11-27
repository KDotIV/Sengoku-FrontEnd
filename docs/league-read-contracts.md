# League read contracts — batch six

Reviewed November 27, 2026 against the Provider DTOs, `LegendQueryService` and `fn_top_scores_by_leagues` in the companion backend checkout. These changes require the frontend and backend working trees to be released together; local verification does not describe deployed QA.

## Dates and metadata

`GET /api/leagues/GetAvailableLeagues` and `GetLeaguesByLeagueIds?leagueIds=…` return `LeagueByOrgResults`. The API spells the game field `game` and the update field `lastUpdate`. Frontend wire interfaces in `services/league.models.ts` preserve those names; `LeagueService` maps them to display fields.

`startDate` and `endDate` originate from PostgreSQL `date` columns. Keep their literal `YYYY-MM-DD` portion, including when legacy serialization adds a midnight time or offset. `CalendarDatePipe` formats that calendar day using UTC explicitly, so the browser's timezone cannot shift it. Missing, invalid and year-0001 sentinel values display “To be announced.” The backend now preserves null dates and tolerates missing organization/game metadata. Unknown game IDs retain a textual fallback.

`lastUpdate`, schedule `startTime` and `lastUpdated` are instants. Preserve explicit offsets; interpret legacy offset-free timestamp strings as UTC. Render them in the viewer's local timezone. Missing instants never become the Unix epoch or year 1.

## Schedule

`GET /api/leagues/GetLeagueTournamentSchedule?leagueIds=…` returns bracket rows, not parent-event rows. The wire fields are `tournamentLinkId`, `tournamentName`, `urlSlug`, `gameId`, `entrantsNum`, `playerIds`, `viewershipUrls`, `startTime` and `lastUpdated`, with `leagueId` identifying the membership.

The backend now selects `tournament_links.start_time`; it previously selected the parent event start. Null bracket times remain null even when a parent start exists. Optional URLs, timestamps and arrays no longer make the whole response fail. Known times sort ascending, followed by unknown times. Zero entrants remains zero; a missing entrant count is “Unknown.” Only valid Start.gg tournament/event slugs become external links.

## Standings

`GET /api/leagues/GetLeaderboardResultsByLeagueId?leagueIds=…&topN=3` returns individual best scoring results for each player, league and game. `topN` limits results per player/game, not the number of players. The backend now forwards the requested limit to the SQL function instead of hardcoding three. The default is three; values outside 1–100 and empty/nonpositive league-ID queries return 400. The schedule endpoint also rejects empty/nonpositive IDs.

| Wire field | Display meaning |
| --- | --- |
| `gainedPoints` | Points for one tournament result; sum unique tournament results within a player/league/game group. |
| `scoreChange` | Server-reported whole-league change; do not sum it across rows or describe it as a per-game change. Null is unknown, zero is valid. |
| `urlSlug` | Result tournament slug; not `eventSlug`. |
| `tournamentCount` | SQL row/group count, not lifetime attendance; do not use it as the player's total participation. |
| `currentScore` | Present in the legacy DTO but not populated by this read query; do not use it as the standings total. |
| `lastUpdated` | Nullable result timestamp; each aggregate displays the latest included timestamp. |

The screen ranks separately by league and game, deduplicates tournament joins, preserves zero scores and uses competition ranks for ties (1, 1, 3). “Scoring results” counts only unique tournaments included in the returned best-N points. It does not claim to count all registered tournaments or all historical participation.

### Remaining score-update issue

The [batch-seven backend handoff](batch-seven-backend-scoring-handoff.md) is the proposed implementation plan. Backend scoring is the required authority; the batch-six frontend aggregation described here is transitional behavior, not the target architecture. The handoff proposes an authoritative read contract and a subsequent frontend switch. No batch-seven backend implementation has been applied by this frontend task.

The legacy `LegendIntakeService.UpdateCurrentLeaderboardResults` path computes deltas from `LeaderboardData.CurrentScore`, although the best-result query does not populate that property. `GetCurrentLeaderBoardResults` also reads result-style columns from `player_leagues` that are absent from the current local schema. This batch verifies read aggregation and wire mapping, **not the correctness of persisted league-change calculations**. A follow-up should define aggregate score ownership (including multi-game leagues), repair the writer/readback query, and test an actual score update end to end. Until then, league-change values are explicitly labeled as server-reported whole-league values.

## Request states and routes

`/leaderboards` shows the catalogue; `/leaderboards/:leagueId` shows details directly, without a duplicate parent catalogue. Registration retains `/leaderboards/:leagueId/register`.

Catalogue, metadata, schedule and standings own separate loading/error/data states. Sections render empty copy only after a successful empty response. A failed schedule does not hide standings; a retry reloads only its section. Requests time out after 20 seconds, explain 429 responses, and retry only on explicit action. Route changes and component destruction cancel pending reads and clear stale data. Invalid IDs and missing leagues have separate states. Tables have labeled scroll regions for narrow screens and keyboard users.

## Verification

Unit checks cover calendar/offset boundaries, leap dates, nulls/sentinels, exact DTO names, scoring aggregation, ties, cancellation, timeout, retry and route reuse. The isolated backend `tests/LocalEnvironment/LeagueReadChecks.cs` seeds a synthetic multi-game league and checks real HTTP responses against PostgreSQL, including top-N behavior and nullable bracket metadata. It runs before both serving and the local end-to-end workflow.

`e2e/local/league-read-workflow.spec.ts` verifies real data first, then overrides only read responses to exercise loading, partial failures, retry isolation, empty states, invalid/not-found routes and metadata recovery. It checks date-only stability and bracket-time conversion in Los Angeles and Tokyo, plus desktop/mobile layout. Existing admin, feed and membership workflows remain part of the local suite.
