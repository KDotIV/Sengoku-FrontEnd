# BracketRunner snapshots and completed runs

The [completed integration handoff](bracket-runner-live-startgg-handoff.md#completed-integration-and-acceptance-evidence) records live acceptance for Can Opener/Lucky, delivered in backend `4405c3f` and frontend `719841d`. It covers player lookup, completed history, snapshot generation and anonymous sharing through the local Provider with real Start.gg data. Synthetic contract checks and deployed-environment acceptance remain separate.

`/bracket-runner` shows tournament URL and player name inputs together on first render, including a disabled preview for signed-out visitors with links to the existing account flows. **Find player** discovers the tournament's singles events and continues directly to player lookup when there is one event. Multiple events pause for an explicit choice while preserving the entered player name. An external Start.gg player ID can replace the exact, case-insensitive gamerTag. Duplicate gamerTags remain separate choices; changing tournament, event, or player clears obsolete matches. Any signed-in Sengoku account can generate or refresh a snapshot; verified Start.gg ownership is not required. The existing `UserService` owns authentication and CSRF, including anonymous profile previews.

`/bracket-runner/:watchId` is public and reloadable. Copy share link uses that stable identity. Sign-in and registration return to validated watch URLs. `/bracket-runner/imports` retains the previous stored-path search and verified-account import flow.

Lookup accepts either the parent tournament or full event URL. Name matching also accepts the server-provided sponsor prefix as `ONi Lucky` or `ONi | Lucky`; the frontend submits the entered name intact and shows returned prefixes in the player choices.

## Contracts and refresh behavior

`BracketSnapshotService` uses these Provider endpoints:

- Credentialed, CSRF-protected `POST /api/players/BracketRunner/Lookup` for event/player discovery.
- Credentialed, CSRF-protected `POST /api/players/BracketRunner/Snapshots` with `eventSlug`, `startggPlayerId`, and `forceRefresh`.
- Public `GET /api/players/BracketRunner/Snapshots/{watchId}` for recovery and polling. This read never requests upstream generation.

Local account/player IDs are not submitted as external player IDs. Snapshot DTOs are separate from legacy import DTOs. Recent public captures are cached in memory (maximum ten watches). Session storage retains at most ten watch-to-event/player selections so an initial failure with a watch ID but no capture can be explicitly retried after reload. This stores no passwords, tokens, cookies, or ownership claims.

Refresh-in-progress responses retain existing cards and poll every five seconds. Other nonterminal watches use the next due time with a five-second minimum and thirty-second maximum read interval, or fifteen seconds when no due time is supplied. A due time is not a delivery guarantee. Reads are sequential and canceled when leaving the screen. Completed, eliminated, and disqualified captures stop automatic polling; explicit refresh remains available for organizer corrections.

Shared cooldown responses retain the returned watch and honor `refreshAllowedAt` and `Retry-After`. A general 429 without a watch body remains a rate-limit error; public read limits also delay polling and explicit checks. Initial 503 responses containing a watch are navigable and retryable. Later failures preserve the last successful capture and show a stale-data message. Ambiguous force-refresh failures trigger a public recovery read and never repeat the POST automatically. A failed recovery read keeps force refresh disabled until a read succeeds. A 404 removes the unavailable capture from view.

## Portrait dossier cards

Each card renders the public profile image (with an initials fallback), gamerTag, up to three games, and up to five server-ranked tournament placements. Labels use entered singles events and actual placement/field size. Player-history dates describe the statistics window. Unavailable public history and a public profile with no qualifying results have distinct messages.

The tracked player and event share one compact summary above **Competitor Path**. Event, phase/pool, state, identity, final placement and win/loss record stay together, with top games visible. **Player history** expands best placements and their date/window metadata on desktop and mobile. Snapshot-captured/published-start timestamps and the redundant completed-run explanation are omitted; useful active/waiting-state explanations remain. A missing tracked dossier still shows event and run context.

The followed player's card has no selection badge. The earliest numbered path step is labeled **Next opponent** when it contains one distinct opponent, or **Possible next opponent** when it contains alternatives. Later steps use **Possible later opponent** (or **Scheduled opponent** for round robin). Unknown-order entries are never promoted to next. Previously visited captures use historical opponent labels. These labels describe the returned capture, not a live guarantee.

Path entries bind to cards by `playerLink === startggPlayerId`; repeated appearances reuse the same card data. Same-step alternatives stay adjacent with conditional-matchup labels, rather than being presented as consecutive matches. The UI renders the server's current path only and does not invent a losers branch or future pool. Visited pools are keyed by `phaseGroupId`, with the latest successful capture retained for each.

The approved **Blended row** keeps three opponent cards and soft shared shadows across **Competitor Path** on desktop. The December 6 refinement aligns compact snapshot controls/share link on the left with the tracked dossier taking most of the top row on the right, bringing Competitor Path directly below both. The top panels stack at narrower container widths; a snapshot without a tracked dossier retains its event/run fallback beside the controls. At 640 px or less of available snapshot width, the carousel shows one compact card with vertical transitions and up/down arrows. A dedicated swipe strip supports vertical gestures while the card retains normal page scrolling. Mobile player histories expand independently. Buttons support keyboard navigation, position changes are announced, reduced-motion preferences are honored, and navigation stops at either end without autoplay.

Competitor cards use compact portrait/name spacing and fit their own content rather than stretching to the tallest card. The latest requested trading-card treatment adds layered borders, framed nameplates and overlapping matchup/game panels. Game badges reuse catalogue artwork by exact Start.gg game ID and show the returned singles-event counts; they do not infer skill, rarity or power ratings. Unknown games and failed/missing artwork keep readable text fallbacks. Top games stay visible on desktop and mobile; best placements and history dates begin collapsed under **Player history**. Expanding one card leaves its neighbours at their natural heights. Full gamerTags, matchup context, outcomes and scores remain readable without truncation.

The snapshot-controls/share-link column now grows with desktop space instead of stopping at 300px. The tracked dossier remains top-aligned in the slightly larger right column; the overview still stacks at narrow container widths. Empty run-record containers contribute no extra spacing.

Browsing advances one entry without API requests. Saved reads of the same capture preserve the current position; a new capture resets it. Active runs with captured history can switch between upcoming and played opponents. Missing dossiers retain the supplied identity and matchup information with a history-unavailable message.

Cards use available phase/pool context, **Current round not published**, and **Players to beat are not yet confirmed.** until the backend supplies authoritative candidate rounds and prerequisites. The removed “Winner of Set #…” placeholder is not rendered. Inline team/clan prefixes also await structured public snapshot data; gamerTags are preserved intact. These additions remain in the [backend matchup-context handoff](bracket-runner-matchup-context-handoff.md).

## Completed-run history

Snapshots render `finalPlacement` and `entrantCount` when supplied. The authoritative state remains completed even if the published start date is in the future; that date is no longer displayed in the compact summary. Card statistics retain the backend's six-month eligibility rules.

`playedSetsStatus: Complete` and a non-null `playedSets` array identify captured history across all visited pools. An empty array is a verified zero-match run. Missing/null history and legacy `NotCaptured` snapshots show a history-not-captured message and can be refreshed through the existing signed-in flow.

The frontend preserves the supplied set order, pool/phase labels, outcomes, published scores, nullable times and actual set links. Each completed set gets a **Played opponent** carousel entry, so rematches and grand-final resets remain separate while reusing the same opponent's dossier data. An expandable **All played sets** list retains the complete run. Terminal captures have no next-opponent badges. Byes are counted separately, and unresolved results never increase wins or losses. Published DQ text is preserved and missing numeric scores stay unreported.

## Verification

Use a Node version supported by `package.json`, with installed Google Chrome:

```powershell
npm run test:unit
npm run test:e2e:bracket
npx tsc -p e2e/tsconfig.json
npm run build
```

The browser suite starts its own loopback Angular server on port 4275. It intercepts API requests with synthetic handoff responses; it needs no backend, real account, or Start.gg access. It exercises the existing login flow, event/player disambiguation, external IDs, anonymous sharing, clipboard sharing, avatar fallback, sparse/unavailable history, alternative opponents, delayed pool assignment, 202 polling, cooldown and generic 429, stale data, CSRF/session expiry, ambiguous refresh recovery, navigation cancellation, initial 503, 404, terminal states, and desktop/mobile layouts. It does not prove deployed API, cookie, database, worker, or upstream integration.

The suite also checks that the player input is visible before any lookup, single-event searches need one submission, invalid IDs do not issue requests, obsolete selections cannot generate captures, awaiting-assignment/seeding states have no invented opponents, refreshed losers paths replace the previous path, and round-robin matches remain visible.

Completed-run coverage checks every set's carousel entry, rematches/reset links, reused dossier identities, final standing, missing scores/times, DQ text, unresolved results, separate byes, terminal polling, legacy snapshots and null-versus-empty history. Carousel acceptance covers three-card desktop geometry, top-aligned snapshot controls beside the wider tracked card, keyboard focus, end limits, stable selection on reads, reset on a new capture, vertical mobile gestures, expandable histories, normal page scrolling, reduced motion, no autoplay, active/history switching, and 320/390 px overflow checks. All 13 synthetic browser tests passed after the December 6 layout refinement, alongside the production build and E2E TypeScript check. The TypeScript check includes the opt-in live configuration; synthetic checks do not establish new live evidence.

For real Angular/Provider integration, start the isolated backend described in [local browser testing](local-browser-testing.md), then run:

```powershell
$env:PLAYWRIGHT_REUSE_SERVER='1' # only when deliberately reusing the local frontend
npm run test:e2e:local -- e2e/local/bracket-runner.spec.ts --output=test-results/local-bracket
```

This test checks the harness-only endpoint and readiness before writes, uses the synthetic local account through the existing login form, searches `Mirror` in `tournament/local-anime`, requires both event and duplicate-player choices, generates a capture, checks card layout on desktop/mobile, and reads the shared snapshot after logout. It uses real local session/CSRF and snapshot persistence; Start.gg remains the harness stub. It does not verify live Start.gg or deployed worker advancement.

For real Start.gg acceptance, the backend owner must first provide the isolated live harness described in its `docs/local-testing.md` at `4405c3f`. With that environment already running, use `npm run test:e2e:live-startgg` and the opt-in variables documented in [the live handoff](bracket-runner-live-startgg-handoff.md#completed-integration-and-acceptance-evidence). This suite creates an ordinary unlinked local account, uses the real lookup/generation flow, verifies anonymous sharing, and exercises the harness-only failure switch. It owns frontend port 4201 and does not start the backend. Never repoint it at a deployment.

Before deployment, apply backend migration `003_bracket_runner_snapshots.sql`, deploy the corresponding Provider and Dispatcher together, regenerate the private CI fixtures, and confirm snapshot worker readiness. Production builds currently target the QA Provider configured in `environment-api.prod.ts`. Validate the new routes, cross-origin session/CSRF behavior, and a real Start.gg capture against that deployment before release.

For an existing public QA watch, the separate `playwright.qa-read.config.ts` suite uses an already-running local frontend on port 4201 whose API proxy targets the QA Provider. Set `SENGOKU_QA_WATCH_ID` to the watch ID and run `npx playwright test --config=playwright.qa-read.config.ts`. This uses fresh anonymous browser contexts and real QA GET responses, verifies desktop/390/320 px layouts, every rematch, clipboard sharing, reload and terminal polling, and asserts zero API writes/CSRF requests. It never runs the isolated-harness registration or fault-injection workflow against QA. The [QA evidence](bracket-runner-live-startgg-handoff.md#qa-compact-summary-and-public-sharing--december-5-2026) records the user-generated Lucky watch and the limits of this check.

## Handoff reassessment — December 5, 2026

The original form hid the player field behind successful event discovery, and the original browser tests followed that sequence without checking the entry screen. The revised form exposes both inputs immediately and regression coverage starts there. The audit also corrected missing CSRF on profile preview, empty-placement text inheriting the rank column layout, and duplicate “Pool” prefixes in server-provided pool names.

| Handoff requirement | Verification |
| --- | --- |
| Any signed-in analyst; existing accounts; external player identity | Real local login, CSRF, lookup and capture; request body checked against the selected external ID |
| Multiple games and duplicate names require choices | Both real local Provider and synthetic browser acceptance; no automatic ambiguous selection |
| Name/ID entry, exact match, empty matches | Initial field visibility, single-event submission, ID validation, empty player results and selection invalidation |
| Public stable watch link and card rendering | Real local capture, anonymous API read and reload after logout; desktop/mobile screenshots |
| Public images, missing/private/sparse history, ordinary links | Card tests and browser acceptance; real local empty-history layout regression |
| Current pool, alternatives, waiting states, loss and round robin | Browser acceptance for same-step alternatives, unassigned/unseeded pools, delayed next assignment, replacement losers path and all remaining round-robin matches |
| Refresh lifecycle and recovery | 202/nonoverlapping reads, shared/general 429, stale data, initial 503, 404, expired session/CSRF, ambiguous force POST and navigation recovery |
| Completed event, cross-pool history, sponsor lookup and anonymous sharing against real upstream | Passed in the isolated live Start.gg flow recorded in the returned handoff; backend `4405c3f`, frontend `719841d` |
| Worker advancement and six-month ranking | Backend responsibilities; frontend renders supplied values. Live completed-run cards were rendered; deployed worker advancement and ranking validation remain separate |
