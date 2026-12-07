# Backend handoff review after batch six

> Historical November 27 review. See [current integration context](current-integration-context.md) for the December 6 assessment: the main runner now uses snapshots, legacy imports live at `/bracket-runner/imports`, feed cooldowns are configurable, and the VIP proxy/Junes handoffs are newer. Backend scoring is delivered in `99e7e06` with verified QA rollout recorded in `875f2ba`. Frontend published-standings cutover is implemented with unit/synthetic and read-only QA browser checks passed. Frontend deployment and production-origin acceptance remain pending in the [frontend record](league-standings-acceptance.md).

Reviewed November 27, 2026 against `C:\Users\fiend\source\Sengoku-Backend\docs\frontend-handoff-2026-11-27.md` and both current working trees through batch six; this is not a statement about deployed QA. Preserve pre-existing working-tree changes when preparing a release.

## Handoff status

| Item | Current implementation | Remaining work |
| --- | --- | --- |
| FE-01: new feed client | `services/feeds.service.ts`, `feeds.models.ts`, and `user.service.ts` use Provider's GUID-based definitions/subscriptions and credentialed, CSRF-protected mutations. | Deployment acceptance. |
| FE-02: routed feeds | `/feeds`: catalogue, previews, My Subscriptions, history, unsubscribe, loading and error states. | Deployment acceptance. |
| FE-03: league/feed mismatch | Removed the numeric league-to-feed subscription action. Event Feeds has its own navigation. | Product/backend contract needed only if league-specific notifications are required. |
| FE-04: Discord connection | Existing webhooks are the default; capability-controlled OAuth, version handling, secret clearing and read-before-retry recovery are implemented. | Real Discord OAuth and destination acceptance. |
| ENV-01: local browser | HTTPS same-origin development proxy and local Chrome workflows exercise secure cookies, CSRF and real local Provider/Dispatcher/PostgreSQL. | Real QA origin/certificate/cookie checks remain separate. |
| FE-05: administrator feeds | `/feeds/admin`, server `isAdmin`, create/edit/delete, server-403 revocation and conflict review. | QA role-change acceptance; local non-admin rejection is covered. |
| FE-06: history/cooldown | Delivery history and distinct states; five-hour minimum copy, no invented send ETA. | Controlled deployment acceptance of cooldown/overflow and received Discord content. |
| FE-07: major calendar | Create/edit/withdraw, version recovery, preserved parent association, dated source-linked starter drafts. | Review and publish actual editions as dates are announced; drafts do not imply automatic annual recurrence. |
| FE-08: contextual errors | Shared helper distinguishes account, bracket, feed, admin, Discord and league errors. Mutations are not automatically replayed. | Continue applying the contexts to future screens. |
| FE-09: league registration | Typed public preview accepts `localPlayerId: null` / `playerId: 0`. Account creation provisions a player; verified linking refreshes/adopts the local identity. The new membership endpoint derives identity from the session. | Deploy the companion backend endpoint before releasing this frontend. |
| FE-10: grouped previews/artwork | Shared `shared/game-catalogue.ts` supplies finder options/artwork, league labels and feed presentation, including Tekken 7 / Tag Tournament 2 and newer games. Feed previews preserve blank unknown times. | Feed game availability still comes from Provider options; real-provider visual acceptance remains. |
| FE-11: legacy runner | Removed the unused nested overlay, `BracketRunnerService` and `TournamentBoardService`. The current routed runner uses `PlayerBracketService`. | No frontend legacy entry point remains. Backend compatibility routes are restricted as described below. |

## Batch-four registration contract

The former `RegisterUserToLeague` operation mixes membership with another password-account creation attempt. Its string response can describe partial completion. It is no longer called by this frontend. Public Start.gg preview is not ownership proof, and an external Start.gg player ID is never submitted as a local ID.

The companion backend change is `SengokuProvider.API/Controllers/LeagueRegistrationController.cs` in the backend checkout:

| Request | Behavior |
| --- | --- |
| `GET /api/leagues/{leagueId}/registration` | Session required. Returns `{ leagueId, playerId, registered, alreadyRegistered }` for the current account. Used on entry, identity change, reload and uncertain-write recovery. |
| `POST /api/leagues/{leagueId}/registration`, body `{}` | Session and CSRF required. Requires a consistent verified Start.gg link, uses the account's local player and stored player name, and validates league availability. Creates membership only. |

Joining is idempotent under the database's `(player_id, league_id)` key. Existing membership returns `registered: true, alreadyRegistered: true`. Missing leagues return 404, unverified identities 403, and inactive/expired leagues or a concurrent identity change 409. User and player locks prevent Start.gg adoption from racing the membership write. Client-supplied identity fields have no effect. No schema migration or account duplication is involved.

The registration route is `/leaderboards/:leagueId/register`. It fetches the league on direct navigation, preserves an allowlisted return destination through sign-up/sign-in, rejects preview/link mismatches, waits for session refresh after adoption, and requires a membership read after an uncertain submission. It does not fall back to the legacy endpoint if the companion backend has not been deployed.

Backend files added/updated for this batch also include `tests/AccountAuthentication.Tests/LeagueRegistrationChecks.cs`, its invocation in `Program.cs`, and synthetic league/profile/OAuth transports in `tests/LocalEnvironment`. The synthetic OAuth provider exists only in the local test executable. The browser intercepts the external consent-page navigation; state validation, callback handling, token exchange through the stub, linking, cookies and membership run through the actual local backend.

## Batch-five authorization and catalogue changes

The legacy `LeagueController` now requires sessions by default and CSRF for every write. Its five catalogue/schedule/standings GET routes remain public. Shared league mutations and leaderboard message sends require Admin. Personal board and league-follow operations enforce the session user; positive organization IDs additionally require Admin. The old `RegisterUserToLeague` operation returns 410 without side effects after session/CSRF validation, directing callers to the supported membership endpoint. Admin access does not permit impersonating another personal-board owner. Exception details are no longer sent in league error responses, and invalid commands are rejected correctly.

The backend authorization matrix is documented in `Sengoku-Backend/docs/legacy-league-authorization.md`. The Core Postman collection now acquires CSRF for league writes. Existing callers of shared writes must use an administrator session; personal callers must use their own identity. Legacy backend board APIs remain for compatibility under these restrictions; their full business behavior is not certified by the authorization tests.

`src/app/shared/game-catalogue.ts` is the frontend's single presentation catalogue: fifteen Start.gg IDs with names, aliases, finder artwork and optional Provider feed headers. Finder, league ranking/schedule labels, feed option labels and feed previews consume it. Provider's options determine which games are actually selectable for feeds; the client never adds unsupported feed IDs. Unknown backend games retain their server label or a `Game <id>` fallback, and unavailable artwork falls back to text. Newer locally illustrated games do not invent Provider header URLs. The environment file's obsolete `GameDictionary` and duplicated feed-header map were removed.

Removed frontend files: `services/bracket-runner.service.ts`, `services/tournament-board.service.ts`, and the three files in the unused nested `bracket-runner-tournament-add-overlay` component. Active player-bracket services, models, routed UI and their tests remain in place.

## Batch-six league reads and presentation

The following describes the historical batch-six implementation. League season dates retain their literal calendar day in every browser timezone. Schedule and ranking wire DTOs are separated from display models and use the actual Provider names. That version aggregated unique best-N tournament results separately for each game, handled ties, and labeled included results separately from lifetime participation. The backend honored `topN`, read bracket start times instead of parent-event times, preserved unknown dates/URLs and tolerated nullable metadata. Catalogue, details, schedule and standings distinguish loading, errors and successful empty responses; retries are isolated and obsolete requests are canceled.

The accepted [published standings contract](league-read-contracts.md) now supersedes client aggregation. Backend `99e7e06` delivers saved per-game scores, ranks, counts, deltas and policy; the public GET does not accept `topN` or trigger calculation. Legacy result APIs remain compatible for result-detail callers. Frontend cutover work preserves the independent request states and calendar/schedule behavior.

## Remaining gaps, in order

1. **Coordinated deployment and QA acceptance.** Release the membership endpoint, legacy authorization and league-read corrections with this frontend. Verify the deployed browser origin, session restoration, CSRF and role changes; real Start.gg consent/adoption; Discord OAuth when advertised; and an authorized Discord destination receiving the actual digest. Local captured transports do not prove external delivery. League two-account isolation is covered locally; add the corresponding feed/subscription browser isolation scenario. Exercise five-hour cooldown/queued overflow without changing production-like cooldown data to speed up a test.
2. **Optional destination contracts.** Twitter/X, Instagram and email with Excel remain planned options. Backend capabilities, authorization, destination validation, payload/file contracts, delivery history and retry semantics are needed before enabling them.
3. **Published-standings release acceptance.** The backend scoring repair and QA rollout are delivered, superseding the historical [batch-seven proposal](batch-seven-backend-scoring-handoff.md). The [backend-owned frontend handoff](../../Sengoku-Backend/docs/frontend-standings-handoff.md) defines the implemented contract and acceptance sequence. Frontend code now displays returned game totals/ranks/counts/deltas and metadata, removes local scoring, preserves baseline/cleared/pending states, and uses GET-only refresh. Unit, synthetic browser and read-only QA browser checks passed; frontend deployment and production-origin acceptance remain pending in the [acceptance record](league-standings-acceptance.md). Backend PostgreSQL/HTTP evidence does not certify those frontend release steps.

Optional backend improvements from the handoff remain optional: exact delivery eligibility times, a public game-header manifest, friendlier OAuth completion redirects, and a league-to-feed association model. None is necessary to operate the current basic feed workflow.

## Verification

See [local browser testing](local-browser-testing.md) for reproducible commands and current results. Production Angular builds still target the QA Provider from `environment-api.prod.ts`; this task does not change that deployment target. Local tests do not send Discord messages or authenticate with real Start.gg accounts.

Batch-five validation passed: 128 Angular tests, production build, browser-test type checking, all six backend regression harnesses and all three local Chrome workflows. The expanded game picker and Provider artwork availability were checked in the browser.

Batch-six validation passed: 141 Angular tests, production build within size budgets, browser-test type checking, all six backend regression harnesses, real-API league DTO/query checks and all four local Chrome workflows. League date display was checked in Los Angeles and Tokyo; desktop/mobile states and layout were reviewed.
