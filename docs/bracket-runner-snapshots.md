# Current-round BracketRunner

`/bracket-runner` shows tournament URL and player name inputs together on first render, including a disabled preview for signed-out visitors with links to the existing account flows. **Find player** discovers the tournament's singles events and continues directly to player lookup when there is one event. Multiple events pause for an explicit choice while preserving the entered player name. An external Start.gg player ID can replace the exact, case-insensitive gamerTag. Duplicate gamerTags remain separate choices; changing tournament, event, or player clears obsolete matches. Any signed-in Sengoku account can generate or refresh a snapshot; verified Start.gg ownership is not required. The existing `UserService` owns authentication and CSRF, including anonymous profile previews.

`/bracket-runner/:watchId` is public and reloadable. Copy share link uses that stable identity. Sign-in and registration return to validated watch URLs. `/bracket-runner/imports` retains the previous stored-path search and verified-account import flow.

## Contracts and refresh behavior

`BracketSnapshotService` uses these Provider endpoints:

- Credentialed, CSRF-protected `POST /api/players/BracketRunner/Lookup` for event/player discovery.
- Credentialed, CSRF-protected `POST /api/players/BracketRunner/Snapshots` with `eventSlug`, `startggPlayerId`, and `forceRefresh`.
- Public `GET /api/players/BracketRunner/Snapshots/{watchId}` for recovery and polling. This read never requests upstream generation.

Local account/player IDs are not submitted as external player IDs. Snapshot DTOs are separate from legacy import DTOs. Recent public captures are cached in memory (maximum ten watches). Session storage retains at most ten watch-to-event/player selections so an initial failure with a watch ID but no capture can be explicitly retried after reload. This stores no passwords, tokens, cookies, or ownership claims.

Refresh-in-progress responses retain existing cards and poll every five seconds. Other nonterminal watches use the next due time with a five-second minimum and thirty-second maximum read interval, or fifteen seconds when no due time is supplied. A due time is not a delivery guarantee. Reads are sequential and canceled when leaving the screen. Completed, eliminated, and disqualified captures stop automatic polling; explicit refresh remains available for organizer corrections.

Shared cooldown responses retain the returned watch and honor `refreshAllowedAt` and `Retry-After`. A general 429 without a watch body remains a rate-limit error; public read limits also delay polling and explicit checks. Initial 503 responses containing a watch are navigable and retryable. Later failures preserve the last successful capture and show a stale-data message. Ambiguous force-refresh failures trigger a public recovery read and never repeat the POST automatically. A failed recovery read keeps force refresh disabled until a read succeeds. A 404 removes the unavailable capture from view.

## Portrait dossier cards

Each card renders the public profile image (with an initials fallback), gamerTag, up to three games, and up to five server-ranked tournament placements. Labels use entered singles events and actual placement/field size. History dates remain separate from snapshot capture and bracket start times. Unavailable public history and a public profile with no qualifying results have distinct messages.

The followed player's card has no selection badge. The earliest numbered path step is labeled **Next opponent** when it contains one distinct opponent, or **Possible next opponent** when it contains alternatives. Later steps use **Possible later opponent** (or **Scheduled opponent** for round robin). Unknown-order entries are never promoted to next. Previously visited captures use historical opponent labels. These labels describe the returned capture, not a live guarantee.

Path entries bind to cards by `playerLink === startggPlayerId`; repeated appearances reuse the same card data. Same-step alternatives stay grouped. The UI renders the server's current path only and does not invent a losers branch or future pool. Visited pools are keyed by `phaseGroupId`, with the latest successful capture retained for each.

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

For real Angular/Provider integration, start the isolated backend described in [local browser testing](local-browser-testing.md), then run:

```powershell
$env:PLAYWRIGHT_REUSE_SERVER='1' # only when deliberately reusing the local frontend
npm run test:e2e:local -- e2e/local/bracket-runner.spec.ts --output=test-results/local-bracket
```

This test checks the harness-only endpoint and readiness before writes, uses the synthetic local account through the existing login form, searches `Mirror` in `tournament/local-anime`, requires both event and duplicate-player choices, generates a capture, checks card layout on desktop/mobile, and reads the shared snapshot after logout. It uses real local session/CSRF and snapshot persistence; Start.gg remains the harness stub. It does not verify live Start.gg or deployed worker advancement.

Before deployment, apply backend migration `003_bracket_runner_snapshots.sql`, deploy the corresponding Provider and Dispatcher together, regenerate the private CI fixtures, and confirm snapshot worker readiness. Production builds currently target the QA Provider configured in `environment-api.prod.ts`. Validate the new routes, cross-origin session/CSRF behavior, and a real Start.gg capture against that deployment before release.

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
| Worker advancement and six-month ranking against real upstream | Backend responsibilities; frontend renders supplied values. Local upstream is synthetic; deployed/live Start.gg verification remains separate |
