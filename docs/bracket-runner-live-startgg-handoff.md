# BracketRunner: real Start.gg verification and completed-run history

> **Completed December 5, 2026:** the backend owner implemented the additive contract,
> the frontend renders completed runs, and the full local application flow passed
> against live Start.gg. See the completion/evidence section below. The original
> investigation and scope boundary are preserved as historical context.

Date: December 5, 2026 (America/New_York).

Status: **backend handoff; no implementation change is being delivered.** Public
Start.gg UI and read-only Start.gg GraphQL responses were checked. The full real-data
Sengoku player lookup → snapshot generation → anonymous sharing flow has **not**
been verified. Earlier passing frontend acceptance tests used synthetic responses;
the earlier local Provider integration used a stubbed Start.gg transport.

The backend owns implementation and the resulting contract. Suggestions below are
requirements/proposals for review, not fields the frontend may assume already exist.

## User requirement

Use [Can Opener Series Vol. 226 Tokon St](https://www.start.gg/tournament/can-opener-series-vol-226-tokon-st)
and its Marvel Tokon event to find **ONi Lucky**, generate a snapshot, and share it
publicly. The event is finished. The snapshot must show the opponents actually
faced throughout his run, rather than only an empty upcoming path.

Keep the existing account/session/CSRF flows. Snapshot generation remains available
to any signed-in Sengoku account; it must not require ownership of Lucky's Start.gg
profile or a verified OAuth link.

## Verified public evidence

Sources: [event overview](https://www.start.gg/tournament/can-opener-series-vol-226-tokon-st/event/marvel-tokon)
and [Lucky's entrant details](https://www.start.gg/tournament/can-opener-series-vol-226-tokon-st/event/marvel-tokon/entrant/25470127).
The identities and final standing were also confirmed through read-only requests
to the official `https://api.start.gg/gql/alpha` endpoint. No Start.gg mutations were made.

| Field | Observed value |
| --- | --- |
| Parent tournament ID | `979978` |
| Event ID / slug | `1766465` / `tournament/can-opener-series-vol-226-tokon-st/event/marvel-tokon` |
| Game | Marvel Tokon: Fighting Souls, ID `107706` |
| Event state / entrants | `COMPLETED` / `26` |
| External player ID | `2954919` |
| Entrant ID | `25470127` |
| Current gamerTag / sponsor prefix | `Lucky` / `ONi` |
| Entrant display name | `ONi \| Lucky` |
| Standing | Placement `1`, `isFinal: true` |
| Displayed record | 7 wins, 1 loss; 8 completed sets |
| Initial phase / pool | Bracket: phase `2470663`, group `3549768` |
| Final phase / pool | Top 8: phase `2470664`, group `3549770` |

Observed matches, grouped by phase and round below. This table does not establish
exact chronological order; use verified set completion/progression data for ordering.

| Phase | Round | Opponent | Lucky's displayed result |
| --- | --- | --- | --- |
| Bracket | Winners Quarter-Final | LDG / BC Møkū | Won, 2–0 |
| Bracket | Winners Semi-Final | UncleJimmyBones | Won, 2–0 |
| Top 8 | Winners Semi-Final | ONi Hyde | Lost, 0–2 |
| Top 8 | Losers Quarter-Final | LYRA theeastsidegoon | Won, 2–0 |
| Top 8 | Losers Semi-Final | LYRA \| RllyShiesty | Won, displayed as W–L |
| Top 8 | Losers Final | FCHAMPRYAN | Won, displayed as W–L |
| Top 8 | Grand Final | ONi Hyde | Won, displayed as W–L |
| Top 8 | Grand Final Reset | ONi Hyde | Won, displayed as W–L |

There are six distinct opponents. Hyde appears in three different sets: one loss
and two wins. Deduplicating match rows by opponent would discard essential history.
The public page linked the last two wins to sets `110856283` and `110856284`.

There is an upstream date inconsistency: the parent page lists December 4–5, 2026,
but the event returned `startAt: 1802133900` (February 9, 2027, 00:45 UTC) while
already `COMPLETED` with final standings. Preserve authoritative completion state;
do not classify this event as upcoming solely from its start timestamp. The existing
six-month history contract excludes future-dated events, so the backend owner should
clarify how this affects placement-card eligibility. A final event standing and
six-month profile statistics are separate facts.

## Gaps found in the current contract and code

These are code/contract findings, not successful end-to-end Sengoku reproductions.
Reference: `C:\Users\fiend\source\Sengoku-Backend\docs\registration-bracket-runner-integration.md`.

1. **Completed runs contain no played-opponent history.** The current handoff defines
   `path` as the current win-through path and explicitly permits empty finished
   paths. In `SengokuDispatcher.Library/Workflows/Players/PlayerOperations.cs`,
   `BracketRunnerService.Capture` skips downloading seed-group sets when the entrant
   is final, builds `Path` only for active nonfinal runs, and loads cards only for the
   selected player and future-path opponents. A finished run therefore cannot supply
   the eight matches observed above. This requires a contract extension, not a frontend
   interpretation of `path`.
2. **Sponsor-prefixed search differs from exact gamerTag search.** In
   `SengokuProvider.Library/Services/Players/PlayerQueryService.cs`,
   `LookupBracketPlayers` currently compares the query only with `player.gamerTag`.
   The observed gamerTag is `Lucky`; `ONi` is a separate prefix. A request for
   `ONi Lucky` will not match that comparison. Define supported prefixed-name syntax,
   retain exact case-insensitive matching, and preserve ambiguous matches. Do not
   heuristically drop the first word in the frontend.
3. **Event-URL discovery mismatches the frontend sequence.** The frontend first
   calls Lookup without a player filter, then looks up the player after identifying
   the event. Parent tournament discovery is supported. For a full game-event URL,
   the current backend validation requires a player ID or gamerTag. Agree on either
   event-only discovery for that URL or a revised documented sequence. The existing
   single-event frontend mock returned a discovery result the backend does not
   currently provide.
4. **Final placement and past matches are absent from the snapshot DTO.** A completed
   state alone cannot tell the frontend that Lucky finished first out of 26, which
   sets were wins/losses, or which cards correspond to historical opponents. Prior
   saved pool captures do not solve first-time generation after an event ends.
5. **The configured local environment is synthetic.** `proxy.local.json` points to
   the local Provider on port 7028. The existing `tests/LocalEnvironment` setup replaces
   GraphQL transport with a stub. It cannot prove the requested real-data application
   flow. A backend-owned live-data verification environment is needed; changing that
   environment is outside this frontend handoff's scope.

## Requested backend handoff

Please define and implement the backend behavior, then return an updated contract
covering these points:

- Actual completed sets across every confirmed pool visited by the entrant, including
  first-time snapshot generation after the event has ended. Keep this separate from
  future candidate opponents and preserve existing upcoming-path semantics.
- Stable set identity, opponent entrant and external player identities, phase/group
  identity and labels, round label, verified result from the selected player's
  perspective, and published score/time where available. Do not synthesize numeric
  scores when upstream only provides a winner.
- A documented order and explicit treatment of missing timestamps, byes, DQs,
  unresolved results, pagination failures, and unsupported formats. Partial downloads
  must not silently become complete histories.
- Distinct historical opponent cards, with existing avatar/history fallback behavior;
  repeated matches reuse card data but remain separate set records.
- Final placement and field size when authoritative, and compatibility behavior for
  already stored snapshots that predate the history contract. Missing history must
  be distinguishable from a verified zero-match run.
- Exact gamerTag and supported sponsor-prefixed name behavior, plus event-URL discovery.
  Keep the selected external ID separate from Sengoku account/player IDs.
- Existing stable `watchId`, public reads, CSRF/session requirements, cooldowns,
  last-good preservation, cancellation recovery, and terminal polling behavior.
- Required migrations/deployment steps, an approved live-data environment and test
  account flow, and a reproducible real-data result for this event/player. No secrets
  belong in the handoff.

An additive history collection (for example, `playedSets`) could meet the frontend
need, but its name, shape, persistence and retrieval strategy are **backend-owner
decisions**. No proposed DTO has been adopted in frontend code.

## Acceptance criteria for the returned integration

1. From the normal BracketRunner form, submit the parent tournament URL and
   `ONi Lucky`. Resolve the Marvel Tokon event and external player `2954919`, with
   entrant `25470127`. Test `Lucky`, the supported prefixed syntax, empty matches and
   duplicate gamerTags; never silently select an ambiguous identity.
2. Repeat using the full event URL. Both supported input forms must follow the
   published lookup contract and reach the same event/player selection.
3. Generate using an ordinary signed-in Sengoku account through existing CSRF flows,
   without requiring ownership or Start.gg verification. Record the real Provider
   response status, `watchId`, snapshot ID and capture time.
4. Show the final run as completed, first of 26 when supplied. Show eight completed
   sets, seven wins and one loss across both observed pools. Preserve all three Hyde
   matches and the grand-final reset; display six distinct opponent dossiers.
5. Label historical opponents as played opponents. Show no next-opponent badge for
   the completed run, and do not invent a future pool or numeric W–L scores.
6. Copy the stable share URL, open it in a fresh signed-out browser context, and
   reload. The same real snapshot and history remain readable without a generation
   POST, session cookie or CSRF bootstrap. Record the anonymous GET result.
7. Verify an explicit refresh respects shared cooldown and retains good history on
   failure. Terminal automatic polling stops; navigation does not replay a force POST.
8. Verify desktop/mobile readability, long names, missing avatars, sparse/private
   histories, actual set links, and compatibility with captures made before the change.

Real-data verification is complete only after the above application flow runs against
live Start.gg. Direct upstream reads and contract fixtures remain supporting evidence,
not substitutes for that check.

## Original investigation boundary (historical)

The attempted backend work and dependent frontend history edits from this investigation
were reverted after the user's scope correction. The original backend checkout is
unchanged. Temporary backend services and tests were stopped; no deployment was made.
Only this handoff and frontend working agreements are intended deliverables. The
existing, previously authorized frontend implementation is preserved.

## Completed integration and acceptance evidence

Implemented on backend branch `cerebral/feature/bracket-completed-history` and frontend
branch `cerebral/feature/bracket-run-history`. The backend-owned contract is in
`Sengoku-Backend/docs/registration-bracket-runner-integration.md`, section
"Completed-run history contract (December 2026)". No new SQL migration is needed;
the existing private snapshot migration remains a prerequisite. Deploy backend first.

The API adds authoritative `finalPlacement`/`entrantCount`, `playedSetsStatus`,
`playedSetsOrder`, `byeCount`, and `playedSets`. Each played row carries set identity/link,
sequence, phase/group identity and labels, round, opponent entrant/player identities,
result and nullable published scores/times. Future `path` semantics are unchanged.
Complete empty histories differ from old `NotCaptured`/null histories. Explicit byes
are counted separately; DQs retain published outcomes/text, unknown results/times stay
unknown, and incomplete downloads never replace the last complete capture. Six-month
card rankings and future-date exclusion are unchanged; final standing is separate.

| Acceptance criterion | Result and evidence |
| --- | --- |
| 1. Parent URL and name matching | Live form passed for `ONi Lucky`, `Lucky`, `ONi | Lucky`, and no match. Backend regression and browser contract tests preserve duplicate gamerTags as explicit choices. |
| 2. Full event URL | Live event discovery and player selection resolve the same event/player/entrant. |
| 3. Ordinary authenticated generation | Live UI registration, session and CSRF; account is non-admin with no Start.gg link. Provider 200; IDs/time below. |
| 4. Complete run | First of 26; 8 sets, 7 wins, 1 loss, both pools, all 3 Hyde matches and reset, 6 distinct dossiers; 1 separate published bye. |
| 5. Historical labels | Played-opponent dossiers, no next-opponent badge, no future pool or fabricated numeric scores. Four winner-only matches retain missing numeric scores. |
| 6. Public sharing | Copied stable watch URL; fresh signed-out context and reload returned 200 and the same snapshot; no generation POST, session cookie or CSRF bootstrap. |
| 7. Refresh lifecycle | Immediate refresh returns 429 with the same watch/capture; database tests enforce shared cross-request claims/cooldowns. Injected upstream 503 retains the saved history. Terminal polling stops and navigation does not replay a POST. |
| 8. Rendering/compatibility | Live desktop/mobile screenshots and overflow checks; contract tests cover long names, missing avatars, sparse/private history, actual set links, old captures and verified zero-match captures. Desktop/mobile screenshots visually reviewed. |

Final real-data application run (December 5, 2026 Eastern; persisted timestamp is UTC):

- Event `1766465`; external player `2954919`; entrant `25470127`.
- Provider generation **HTTP 200**.
- Watch ID: `bbbb5da0-97d1-43e8-9d4c-22a709519c1d`.
- Snapshot ID: `2c099b96-98b8-4b1d-85c0-a63ba1dfdfb9`.
- Capture time: `2026-12-06T03:15:16.0986755+00:00`.
- Anonymous saved-snapshot GET and reload: **HTTP 200**.
- Local share URL: `https://localhost:4201/bracket-runner/bbbb5da0-97d1-43e8-9d4c-22a709519c1d` (disposable local database, not a deployed link).
- Played set IDs in returned order: `110853333`, `110853337`, `110856280`, `110856296`, `110856297`, `110856298`, `110856283`, `110856284`.

Verification: all six backend regression harnesses plus isolated PostgreSQL/HTTP
integrations passed; 177 frontend unit tests, 10 BracketRunner browser contract tests,
production frontend build, and the opt-in live Start.gg browser test passed. The build
retains the pre-existing player-card CSS budget warning. No fresh CodeQL or deployed
QA run is claimed. Azure key continuity, real OAuth consent and real message delivery
are outside this isolated live-data check.

Reproduce with the backend's documented `-LiveStartggSettings` serve-only mode and
`npm run test:e2e:live-startgg` here. Set `SENGOKU_LIVE_STARTGG=1` and
`SENGOKU_LIVE_FAILURE_FILE` to that run's ignored `startgg-unavailable` path; see
`Sengoku-Backend/docs/local-testing.md` for setup. The test owns frontend port 4201,
uses Provider port 7028, creates a disposable ordinary account, and never calls real
Discord/Service Bus/OAuth. Only the Start.gg token is read from private settings.

Ignored reproducible artifacts: `test-results/live-startgg-evidence.json`,
`live-history-desktop.png`, `live-history-mobile.png`,
`history-contract-desktop.png`, and `history-contract-mobile.png`. No credentials,
cookies or CSRF tokens are included. Public screenshots are evidence, not substitutes
for the asserted application flow.
