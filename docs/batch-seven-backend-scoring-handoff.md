# Batch seven backend scoring handoff — historical proposal

Prepared November 27, 2026 for implementation in `C:\Users\fiend\source\Sengoku-Backend`.

**Superseded December 6, 2026.** Backend runtime `99e7e06` implements authoritative
league scoring; rollout record `875f2ba` documents its verified QA deployment. The
[implemented frontend handoff](../../Sengoku-Backend/docs/frontend-standings-handoff.md)
and [backend scoring specification](../../Sengoku-Backend/docs/league-scoring.md)
are now the contract authority. Frontend cutover is implemented in the working tree
based on `4b6351d`, with unit/synthetic and read-only QA browser checks passed;
frontend deployment and production-origin acceptance remain pending in the
[acceptance record](league-standings-acceptance.md). The November
proposal below is retained as historical rationale and acceptance intent, not as
current missing backend work or authority to edit the backend checkout.

Key differences from this proposal: the first publication is always a repair
baseline with null prior scores/deltas, including newly populated leagues; a prior
empty publication can establish trusted zero for later additions. The final DTO
includes explicit `leagueTotals` with `scope: 'wholeLeague'`. Database definitions
and migrations are versioned private assets; the old public-migration suggestion
below does not apply. Backend owns canonical duplicate selection and can reject
conflicts rather than trusting row time/order. Do not copy the illustrative DTO
below in place of the implemented contract.

## Required outcome

Make the backend the source of truth for league scoring: eligible results, best-result selection, totals, ranks, included-result counts, score changes, and scoring policy. The frontend should render an authoritative standings response and format dates/names; it should not sum points, select the best results, assign ranks, or calculate deltas.

Repair the legacy recalculation operation and provide the new read contract together. Correcting saved totals alone leaves the browser calculating a second version of standings. Batch six's frontend aggregation is a temporary consumer of result rows, not the desired scoring authority.

The proposed policy below preserves the screen's best-three, per-game presentation. Adopt it as a backend rule or explicitly revise it in the backend contract before frontend integration. The client must follow the returned policy rather than retain its own `topN = 3` constant.

## Historical failure points

| Location in the backend checkout | Problem to address |
| --- | --- |
| `SengokuProvider.Library/Services/Legends/LegendQueryService.cs`, `GetCurrentLeaderBoardResults` | Reads `player_leagues` but requests nonexistent `gained_points`, `tournament_id`, and `urlSlug` columns. Does not map the real `current_score`. Nonempty reads fail against the current local schema. |
| Same file, `QueryLeaderboardResultsByLeagueIds` | Returns individual tournament results in `GainedPoints`; `CurrentScore` is not populated. Keep result rows distinct from aggregate standings DTOs. |
| `SengokuProvider.Library/Services/Legends/LegendIntakeService.cs`, `UpdateLeaderboardStandingsByLeagueId` | Requests best two results. Batch six now honors that argument; the current screen requests three. `leagueIds.Length < 0` also cannot validate an empty array. |
| Same file, `UpdateCurrentLeaderboardResults` | Keys previous values only by player ID, so the same player in multiple leagues collides. Iterates individual results without aggregation, subtracts default-zero `CurrentScore` values, and never assigns `CurrentScore` to the record it saves. |
| Same file, `IntakeUpdatedLeaderboardresults` | Repeated result rows update the same membership record. `SuccessfulPayers.Add(result)` reports affected-row counts as player IDs. Continuing after database errors inside one transaction can also leave a PostgreSQL transaction aborted. |
| `database/schema/local-baseline.sql`, `fn_top_scores_by_leagues` | Applies best-N ranking before resolving duplicate player/tournament results. Equal-point selection lacks a stable secondary key. Its `tournament_count` is not a player's total participation. |
| Same schema, `player_leagues` | Primary key is `(player_id, league_id)`; a single `current_score`/`score_change` cannot represent separate game standings. |
| `SengokuProvider.API/Controllers/LeagueController.cs` | `PUT /api/leagues/UpdateLeaderboardStandingsLeague` remains the Admin/CSRF-protected update entry point. Keep those protections when replacing its implementation. |

At proposal time, the baseline schema was evidence of the local contract, not proof of QA's migration state or corrupted data. The implemented migration/backfill is now owned by Backend's private database assets and recorded rollout; do not publish private schema definitions in this repository.

## Proposed backend scoring policy

| Concern | Proposed rule |
| --- | --- |
| Scope | Calculate each `(leagueId, gameId, playerId)` independently. Never combine different games to assign a game rank. |
| Scoring limit | Backend-owned best three unique tournament results per scope. Return the effective limit and policy version in the response. Arbitrary client `topN` values must not control published standings. |
| Eligibility | Preserve current membership and tournament-to-league joins. Registration status and league date ranges must not silently remove historical scores. The current SQL does not filter `standings.active`; preserve that behavior unless a documented backend policy deliberately changes it. |
| Duplicate results | Resolve one authoritative current result per player/tournament before selecting the best three. Collapse duplicate joins. For conflicting source rows, use the ingestion system's current revision, not the highest historical score. If no current revision can be determined, reject publication with a contextual conflict and preserve the last published standings. |
| Best-result order | Points descending, then tournament ID ascending for equal points. Input/SQL row order must not change which results count. |
| Points | Sum the selected current results using checked arithmetic. Preserve legitimate zero or negative point values; do not clamp them in the frontend. Validate numeric limits before storing/serializing. |
| Count | Number of distinct results included in that sum, from zero through the configured limit. Name it `scoringResultCount`; it is not lifetime attendance. |
| Rank | Competition ranking by total points within league/game: `1, 1, 3`. Apply a stable server display order within ties without changing their equal rank. |
| Unknown game | Use an explicit unassigned group (`gameId: null` in the new contract), separate from known games. Handle its unique storage key deliberately; missing game metadata must not merge into a real game or silently discard points. |
| No results | Newly registered players without results are absent from ranked rows. A previously scored player whose results are removed must have the saved total cleared to zero; return any retained cleared row with `rank: null` and `scoringResultCount: 0`, excluded from competition ranking. A genuine zero-point result still receives a rank. |
| Time | `calculatedAt` is a UTC instant for the published calculation. `lastResultUpdatedAt` is the latest included source-result timestamp and can be null. Do not use `CURRENT_DATE` as a calculation instant. |

Source-result identity needs particular attention: the local `standings` primary key is `entrant_id`, so the database does not currently enforce one row per player/tournament. Do not copy the frontend's “take the higher duplicate score” fallback into the authoritative calculator; a legitimate correction can lower points.

## Saved totals and score change semantics

Persist authoritative game totals keyed by league, game, and player, with a league publication revision and policy version. Separate result-row models, saved-score models, and public standings DTOs. A result DTO requiring a tournament ID/URL is unsuitable for a saved aggregate.

For each published update, `scoreChange = currentScore - previousScore` within the same game scope. `previousScore` comes from the prior committed publication, not from an unpopulated C# property. Preserve the inputs or an audit reference needed to explain which tournament results contributed to the total.

Keep a whole-league compatibility total in `player_leagues` only with explicit semantics: sum that player's per-game best-three totals, including the separate unassigned group. Its change compares previous and current whole-league totals. It must never be presented as one game's change or used to rank players across different games. Return it separately from game standings if consumers still need it.

Example with a known, valid previous publication:

| Scope | Previous score | Current selected results | Saved score | Saved change |
| --- | ---: | --- | ---: | ---: |
| Guilty Gear Strive | 180 | 90, 70, 50; fourth result 30 excluded | 210 | +30 |
| Street Fighter 6 | 650 | 700 | 700 | +50 |
| Whole-league compatibility total | 830 | Sum of the two game totals | 910 | +80 |

Define publication behavior explicitly:

- **Unchanged scoring input and policy:** return a no-op with the existing revision, totals, timestamps, and deltas. A retry must not erase `+30` by publishing `210 - 210 = 0`.
- **Changed scoring input but unchanged total:** publish a new revision if the current results or their relevant revisions changed; a zero delta is legitimate. A new lower result outside the best three is one such case.
- **First score after a trusted zero baseline:** previous score is zero and the change equals the new total.
- **Migration or repair baseline:** legacy saved totals cannot be assumed trustworthy. Rebuild from source results and publish `previousScore: null`, `scoreChange: null`, with `isBaseline: true`. Do not fabricate a historical gain. Later revisions compare against this validated baseline.
- **Removed or corrected results:** recompute all affected scopes, including scopes that no longer appear in the current result query. Persist downward changes and cleared totals instead of leaving stale positive values.

If legacy nonnullable `player_leagues.score_change` remains during migration, its compatibility baseline value can be zero, but the new API must use explicit baseline metadata and nullable changes. Do not infer a trusted zero delta from that compatibility column.

## Recalculation and publication

Implement one backend calculation path shared by the update operation and authoritative standings publication. Suggested sequence:

1. Validate a nonempty set of positive league IDs, deduplicate them, verify all requested leagues exist, and reject invalid scope before writing. Keep Admin authorization and session CSRF validation ahead of side effects.
2. Start a transaction and serialize overlapping recalculations by league, acquiring locks in sorted league-ID order. Read previous publications and source inputs consistently. A lock around only the final `UPDATE` is insufficient.
3. Resolve canonical results, apply the backend policy, and calculate game aggregates. Consider the union of current eligible scopes and previously published scopes so removals are processed.
4. Compare a canonical source revision/fingerprint plus policy version to the prior publication. An identical request is a no-op. The fingerprint must account for result corrections, deletions, membership/linkage changes, game changes, and the policy; a timestamp maximum or row count alone is insufficient. Exclude polling/last-seen timestamps that change without a change to scoring inputs.
5. Calculate deltas from the locked previous publication, then calculate competition ranks and compatibility totals. Write all records and the publication revision atomically.
6. Commit before reporting success. For a request covering several leagues, use all-or-nothing behavior: one invalid league or write failure must not produce a misleading partially successful response.
7. Return publication revisions and actual scoped player identities/counts. If the old `SuccessfulPayers` field is retained for compatibility, populate real deduplicated player IDs, not affected-row counts; use league/game/player keys in the new result records.

Use an isolation/source-version strategy that handles source ingestion racing a calculation. Readers must see either the old complete publication or the new complete publication. If results change after the calculation's source snapshot, expose the publication as pending refresh and arrange another backend calculation; do not falsely mark it current. Bound retries for serialization conflicts and keep them internal to the transactional operation.

Connect refresh behavior to backend result intake/correction, tournament-league links, player membership removal/adoption, and scoring-policy changes. Reuse existing backend job/outbox patterns where suitable, or recalculate within the responsible backend workflow. The Admin PUT remains an explicit repair/recalculation operation. Neither public GET requests nor the browser should initiate scoring writes. Document the chosen refresh mechanism and its failure/retry behavior before release.

## Proposed authoritative API contract

Add a public `GET /api/leagues/{leagueId}/standings` returning one coherent publication. Keep the existing result-row GET available during migration; changing its array elements into aggregates in place would break the batch-six client.

The new GET does not accept a scoring `topN`. It returns policy and authoritative numbers. If historical or what-if queries are needed later, distinguish those from published standings explicitly.

Example response, showing one player and one game for brevity:

```json
{
  "leagueId": 900023,
  "revision": 7,
  "calculatedAt": "2026-11-27T20:00:00Z",
  "freshness": "current",
  "isBaseline": false,
  "policy": {
    "version": "best-results-v1",
    "resultsPerPlayerPerGame": 3,
    "ranking": "competition"
  },
  "games": [
    {
      "gameId": 33945,
      "players": [
        {
          "playerId": 900601,
          "playerName": "Local Ace",
          "rank": 1,
          "currentScore": 210,
          "previousScore": 180,
          "scoreChange": 30,
          "scoringResultCount": 3,
          "countedTournamentIds": [900611, 900612, 900613],
          "lastResultUpdatedAt": "2026-11-27T15:00:00Z"
        }
      ]
    }
  ]
}
```

Contract requirements:

- Return numbers and stable server ordering; the frontend must not reconstruct or override them. `scoreChange` inside a game always has game scope. If included, place whole-league totals in a separate `leagueTotals` collection with an explicit scope.
- `revision` identifies the committed publication. `calculatedAt` and `revision` can be null before any publication; return `games: []` with `freshness: "pending"` in that case. An existing publication awaiting recalculation also returns `freshness: "pending"` and its last committed data. Reserve `freshness: "current"` for inputs matching the published source version.
- A successfully calculated empty league returns `200`, `games: []`, and a committed revision. That is distinct from pending work, a backend failure, or a missing league (`404`).
- A baseline has null previous scores/deltas. A normal recalculation can also introduce new players with a genuine previous zero. Return null ranks only for explicitly unranked rows; unknown times remain null.
- Avoid a cached response that mixes policy, rows, deltas, or ranks from different revisions. Keep safe contextual errors; do not disclose SQL or raw exception details.

Keep `PUT /api/leagues/UpdateLeaderboardStandingsLeague` and its existing command envelope as a compatibility adapter to the repaired service, or introduce a versioned replacement and document the transition. It must not accept authoritative totals, ranks, score changes, or arbitrary scoring limits supplied by the client. Specify the final response shape, no-op behavior, 400 validation, 404 scope handling, conflict behavior, and failure statuses in backend documentation and Postman/OpenAPI examples.

## Required acceptance tests

Use isolated real PostgreSQL tests for stored values and transactions, plus HTTP tests for the API boundary. Do not certify this with mocked calculator outputs or frontend-only sums. Seed known trusted previous publications explicitly for delta tests; migration-baseline tests are separate.

| Scenario | Required assertions |
| --- | --- |
| Nonempty prior-score read | Read actual aggregate columns successfully; no tournament-only columns required. Previous total is the seeded value, not zero. |
| Best-three selection | Results 90, 70, 50, 30 produce stored/API total 210, count 3, and the three expected tournament IDs. Shuffle inputs and get the same result. |
| Known previous total | Previous 180 becomes 210 with saved/API change +30. Check rows after commit and through a fresh service/connection. |
| Multi-game league | Strive 210 and SF6 700 stay separate; with previous values 180/650, game deltas are +30/+50 and compatibility total/change are 910/+80. |
| Same player in multiple leagues | No duplicate-key failure or cross-league subtraction; each league retains its own score and change. |
| Tied and zero scores | Players on 210, 210, and a genuine zero result receive ranks 1, 1, 3. Stable display order does not break equal ranks. |
| Equal result points | Equal-point tournament choices follow the documented stable key. Repeated SQL executions select the same three IDs. |
| Duplicate join/result input | A duplicated result does not occupy two best-three slots or inflate count/points. A newer correction from 90 to 40 must not retain 90 simply because it is larger. Ambiguous conflicting source rows fail without publication. |
| Correction and deletion | Starting from 90,70,50,30 = 210, correcting 90 to 40 yields 70+50+40 = 160 and change -50. Deleting the 70 next yields 50+40+30 = 120 and change -40. |
| All results removed | Clear saved total to zero with a negative delta from its previous value; no stale positive membership total. Any retained row has count 0/rank null and does not distort other ranks. |
| Initial and migration baselines | New score from trusted zero gets the actual positive delta. Rebuilt historical data gets null previous/delta and `isBaseline: true`; the next valid revision compares with that rebuilt total. |
| Identical recalculation or lost response | A replay preserves total, prior delta, timestamp, and revision; no duplicate history/event or notification side effects. |
| New noncounting result | A changed source revision outside best three leaves total unchanged, records the chosen publication semantics, and reports a legitimate zero change for the new revision. |
| Simultaneous recalculations | Two calls for the same inputs publish once. Overlapping multi-league calls avoid deadlock and cannot subtract against an obsolete score. |
| Source change during calculation | Readers never see mixed revisions; new source data is reflected in that publication or remains visibly pending for a subsequent backend calculation. |
| Forced transaction failure | Failure after some row writes rolls back all requested league totals, compatibility fields, revisions and deltas. No success list claims committed players. |
| Empty, unknown, and invalid input | Empty valid league succeeds; nonexistent league returns 404; missing/null/empty/nonpositive ID input returns 400; duplicate IDs do not repeat writes. Unknown game and missing timestamps follow the contract. |
| Policy and arithmetic | A backend policy-version change recomputes consistently. Client-supplied topN/totals cannot alter publication. Supported negatives are retained; overflow fails atomically rather than wrapping. |
| Authorization and CSRF | Anonymous mutation 401; ordinary account 403; Admin without valid CSRF 400; authorized valid request succeeds. Public standings GET remains read-only and safe. |
| Durable readback and response IDs | Reload/restart returns saved scores, changes and publication metadata. Reported player IDs are real IDs (use fixture IDs greater than 1), scoped to the correct leagues/games. |

`tests/LocalEnvironment/LeagueReadChecks.cs` already provides a 90/70/50/30 multi-game fixture and real HTTP reads. Extend it for the new contract, but add a dedicated recalculation integration suite covering publication and failures. `tests/AccountAuthentication.Tests/LegacyLeagueChecks.cs` uses workflow spies for authorization; keep those checks and add real persistence coverage rather than replacing it with another spy. Register any new suite in the solution and `tests/Run-RegressionTests.ps1` so the standard command actually runs it.

## Historical migration and frontend integration sequence

1. Add versioned schema changes for authoritative game scores/publication metadata and canonical result handling. Preserve membership keys, identity relationships and existing consumers. Add indexes for league/game/player result selection and publication reads. The delivered implementation uses Backend-owned private database assets, superseding the original public-migration suggestion.
2. Implement the shared calculator, transactional recalculation, refresh triggers, and additive GET. Repair the legacy adapter and its response identities. Keep the old result GET compatible during this stage.
3. Run migration/backfill tests on disposable data. Rebuild affected historical leagues from source results as explicit baselines; do not use possibly invalid legacy totals to invent changes. Compare persisted output to independent expected fixtures.
4. Deliver the implemented contract, migrations, backfill procedure, and passing test evidence to the frontend task. Backend contract decisions supersede the proposals in this handoff.
5. In a subsequent frontend change, consume `games[].players[]` directly, remove scoring and ranking from `components/leaderboard/league-rankings.ts`, remove the hardcoded `topN` in `league-details.component.ts`, and replace result-row requests in `services/league.service.ts`. Read policy copy from the response and render per-game changes with the correct label. Handle pending publication, baseline nulls, and unranked cleared rows explicitly. Keep the existing independent loading/error/retry behavior.
6. Add frontend contract/browser tests proving that the UI displays backend-supplied scores, ranks, counts and changes verbatim—even when a local recomputation or a hardcoded limit would disagree. The frontend must not silently fall back to local scoring when the new endpoint fails.
7. Deploy the backend and backfill before switching the frontend to the new contract. Retire legacy aggregation/compatibility fields only after their callers have migrated. Update the handoff gap review once recalculation and the frontend transition are actually complete.

## Delivered backend and remaining frontend boundary

Backend's implemented handoff reports the shared policy/publisher, stored game
scores and compatibility totals, transactional refresh/clearing, public GET,
private migration/backfill, PostgreSQL/HTTP tests and verified QA rollout. Its
rollout record includes 14 revision-one baselines, 147 player/game totals, eight
empty leagues, storage/API agreement and unchanged repeated publication. These
are attributed backend observations, not fresh frontend checks or permanent QA
test constants.

The frontend working-tree cutover now consumes the aggregate response, removes local
scoring, distinguishes publication states and keeps refresh GET-only. Unit and
synthetic and read-only QA browser checks passed. Frontend deployment and
production-origin acceptance remain separate release work, recorded in
[frontend acceptance](league-standings-acceptance.md).
The [league read contract](league-read-contracts.md) describes the implementation
boundary. Preserve the legacy result API for compatibility. Never infer frontend
deployment or cross-origin acceptance from backend tests alone.
