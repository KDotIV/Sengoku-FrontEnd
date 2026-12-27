# Sengoku frontend working agreements

## Start here

- For the connected TV_FGC page, start with the
  [MVP priorities](docs/mvp-priorities.md) and [playback handoff](docs/watch-guide-integration-handoff.md).
- For audience and capacity work, resume from the [monitoring tracker](docs/audience-monitoring-plan.md).
  Keep browser estimates, confirmed playback, active network addresses and database
  connections separate. Record aggregate evidence and distinguish proposed telemetry
  from measurements available today. The monitoring MVP is service-only.
  Keep individual addresses out of Frontend, Azure dashboards and handoffs.
- Read [current integration context](docs/current-integration-context.md) for the
  December 27, 2026 release map, accepted handoffs, verified gaps and evidence limits.
  Recheck repository revisions before carrying its deployment observations forward.
- Read the actual routes, services and current sibling handoffs before acting on
  older chat history. November's feed backlog and October's main BracketRunner flow
  are historical; snapshot generation and legacy imports now have separate routes.

## Frontend, Backend and Junes boundary

This chat/repository owns frontend work. Resolve sibling checkouts from the current
workspace: on this workstation they are `C:\Users\Brwnber\source\repos\Sengoku-Backend`
and `C:\Users\Brwnber\source\repos\Sengoku-Junes`. Older handoffs name
`C:\Users\fiend\source`; those are historical locations, not additional targets.
Both siblings are read-only references unless the user explicitly authorizes work
there. Integration handoffs define the boundary; do not edit sibling instructions,
code, configuration, migrations, fixtures, branches or worktrees as a side effect.

- Do not start/reconfigure Backend or Junes services, activate discovery/polling,
  deploy hosts, or insert real VIP sources merely because a frontend integration
  gap is discovered. Documentation of a launcher is not authorization to run it.
- A request to assess the handoff, verify an integration, or fix frontend behavior
  does not authorize backend implementation. Ask for explicit backend scope only
  if needed; otherwise produce a concrete handoff and continue independent
  frontend work.
- When the API lacks required data or behavior, document the verified evidence,
  current contract, missing behavior, and acceptance criteria in `docs/`. Let the
  backend owner determine the implementation and publish an updated handoff.
- Do not implement frontend code against an invented or unapproved backend DTO.
  Clearly label any suggested contract as a proposal, not an existing endpoint.
- Do not rebuild the existing account flows. Reuse `UserService`, session/CSRF
  handling, and validated sign-in/registration return destinations. Use its
  credentialed reads and protected POST/PUT/DELETE helpers; do not replay writes
  automatically or allow a write waiting on CSRF to cross an account change.

## Verification and evidence

- Identify whether the configured backend uses real Start.gg data or synthetic
  fixtures before claiming live verification. Localhost does not imply live data.
- Separate unit/contract tests, synthetic local integration, direct Start.gg API
  reads, and the actual frontend → Provider → Start.gg → snapshot → anonymous
  sharing flow. Passing one does not prove another.
- For requested real-data checks, record the event and external player identity,
  observed lookup result, snapshot state/watch ID, and anonymous share result.
  If the necessary live backend or authorized account is unavailable, report that
  precise limitation and hand it off; do not silently reconfigure the backend.
- Do not log or commit credentials, session cookies, CSRF tokens, or private
  backend configuration. Use public, minimal evidence in handoffs.
- Preserve earlier authorized work. Revert only edits made for the current task,
  using targeted reverse patches or a reviewed backup when needed.

## Local cleanup

Preserve local settings, private tools, audit reports, verification fixtures,
handoffs and rollback copies. Never sweep `tmp/`, `docs/`, `.local-e2e/` or all
ignored files. Keep private inputs and helpers out of Git and site builds.

Before deleting generated output, list the exact disposable paths and check
that no build, viewer test or development server still uses them. Resolve
each path inside this checkout. Reject wildcards, links, protected files and
their parent directories. Use only the approved literal paths. Verify retained
inputs against their SHA-256 fingerprints before and after cleanup. Stop if a
required input is missing or changed.

Leave sibling checkouts untouched. For separately authorized Junes cleanup,
follow its `AGENTS.md` and run its private guard from the Junes root before
and after cleanup. Keep the lineup and trust bundle read-only in Junes.

## Repository hygiene and history

- Keep private/local operational scripts, database migrations/assets and credentials
  out of this frontend repository and its Git history. Add matching `.gitignore`
  rules before creating local artifacts; use ignored `tmp/` for one-off tooling,
  audit reports and history-cleanup work. Do not force-add ignored private files.
- Keep required npm commands, build/deployment configuration and automated tests
  tracked and reproducible. The owner explicitly exempted this tooling from the
  scripts exclusion. `playwright.local.config.ts` is sanitized loopback test
  configuration, not private machine configuration. New tooling exceptions must
  be explicit, reviewed and contain no real credentials.
- Never embed real tokens, passwords, webhook URLs, private keys, connection
  strings, browser storage states or secret-bearing captures in source, fixtures,
  documentation or logs. Clearly synthetic credentials confined to disposable
  local tests are not production secrets. API origins, public IDs and references
  to GitHub/Azure-managed secrets are not secret values.
- `.gitignore` neither untracks existing files nor removes earlier commits. Check
  the index and all available refs when auditing an exposure. Report only paths,
  categories and counts; never print detected values. A scan is evidence within
  its documented scope, not proof that every clone or binary artifact is clean.
- For a verified exposure, remove the material from current tracking, revoke or
  rotate credentials with their owner, and prepare a narrowly scoped history
  cleanup. Preserve unrelated work; verify the rewritten trees and use explicit
  branch leases for an authorized published rewrite. Do not bypass branch
  protection or overwrite concurrent work. Coordinate existing clones/forks and
  GitHub retained references; a force push cannot erase copies held elsewhere.
- Review the last 30 days of commits for context before removing redundant code.
  File age alone is not a deletion reason: verify routes, imports, templates,
  configuration and tests first. Preserve active features and accepted handoffs.

## BracketRunner product context

- Preserve the Portrait dossier's identity and data in the requested layered
  trading-card treatment for Competitor Path: framed nameplates, overlapping info
  panels and game artwork/badges. Exact Start.gg game IDs select catalogue assets;
  unknown IDs or missing artwork retain neutral text fallbacks. Event counts describe
  participation, not a fabricated skill rating, rarity, power score or rank.
  Opponent badges describe
  next/possible-next opponents only when the returned current path supports that.
- The approved Blended row layout keeps **Competitor Path** at full width: three
  opponents horizontally on desktop, one compact dossier with vertical navigation
  on mobile. The latest December 6 refinement widens the snapshot-controls/share-link
  column on the left, moving the tracked dossier into the slightly wider right column;
  Competitor Path follows directly below. These top panels stack on narrow screens.
  This supersedes the earlier full-width tracked-dossier placement. Team/clan tags belong beside names.
  Competitor cards fit their own content instead of stretching to the tallest card.
  Keep their portrait/name spacing compact, top games visible, and placements plus
  history dates behind “Player history” on desktop and mobile. Expanding one card
  must not stretch its neighbours; preserve full names and matchup/result text.
  Combine event/phase/pool, status, placement and run record with the tracked
  player's identity in one compact summary. Keep top games visible; put best
  placements and their history dates behind “Player history” on every screen size.
  Omit snapshot-captured/published-start timestamps and the redundant completed-run
  explanation from that summary. Keep useful waiting/active-state explanations.
  The user removed “Winner of Set #…” from the interim design. Use “Current round
  not published” and “Players to beat are not yet confirmed.” while that context
  is unavailable; never infer it from path-step numbers or arbitrary set references.
  Prefixes must await structured snapshot data; do not split existing gamerTags.
  Additional data requirements are in the
  [matchup-context handoff](docs/bracket-runner-matchup-context-handoff.md).
- Finished brackets must support reviewing actual opponents faced, including
  losses, repeated opponents, grand-final resets, and earlier pools. Use the accepted
  backend-owned played-set contract; an empty future path is not a match history.
- Never reconstruct played matches from hypothetical candidates, infer outcomes
  from card statistics, or call a completed opponent a next opponent.
- Sponsor prefixes and gamerTags are distinct Start.gg fields. Do not strip a
  prefix heuristically or silently select a player when names are ambiguous.
- The concrete real-data case and completed acceptance evidence are documented in
  [the live Start.gg handoff](docs/bracket-runner-live-startgg-handoff.md).
  The accepted completed-run contract is in backend commit `4405c3f`, with frontend
  integration in `719841d`. Backend `190fa9b` includes that commit as of December 6;
  recheck ancestry and deployment evidence rather than assuming any checkout or
  deployed API has the same contract.
- Only `playedSetsStatus: Complete` with an actual array confirms captured history.
  An empty array verifies zero matches; null or missing history remains unknown.
  Preserve server set order, separate byes from the record, and never invent scores.

## Snapshot and legacy route boundaries

- Main `/bracket-runner` uses `BracketSnapshotService`: tournament/event URL plus
  exact gamerTag or an external Start.gg player ID. Any signed-in account can look
  up/generate/refresh with CSRF; verified ownership is not required. Never confuse
  an external ID with the account's local player ID or silently resolve ambiguity.
- `/bracket-runner/:watchId` is public and reloadable. Public GET reads saved data
  and never generates upstream work. `/bracket-runner/imports` alone retains the
  previous `PlayerBracketService` stored-path/verified-account import workflow.
- Honor server cooldowns, preserve last-good captures on refresh failure, recover
  uncertain writes with a read, and stop polling terminal captures. Keep snapshot
  DTOs distinct from legacy import DTOs. Both backend snapshot/card caching and a
  bounded frontend watch cache already exist; measure before adding another cache.

## Feeds, leagues and shared conventions

- Feeds use GUID definitions/subscriptions, not numeric league IDs. Discord webhook
  setup is primary; OAuth is capability-controlled. X, Instagram and email/Excel
  remain planned. Use Provider options to decide supported channels and games.
- Feed-card banners are decorative previews of configured game filters, not
  confirmation of upcoming tournaments. Reuse local catalogue art by exact game ID,
  retain Provider game names and subscription status, and use neutral fallbacks for
  unavailable artwork. Multi-game artwork must not change the feed's actual filters.
- Selecting a feed opens a focused detail view and hides the other feed cards, with
  a back action to the list. Keep curated-feed details and Discord subscription
  controls beside each other on desktop and stacked on mobile; put upcoming events
  before delivery history. History is last and only rendered/requested when session
  `isAdmin` is true (the existing `sengoku_admin` privilege). Frontend hiding is not
  server authorization. Backend `e2036ba` requires Admin and subscription ownership.
  Preserve owner scope and handle mid-session privilege changes. See the
  [current history contract](../Sengoku-Backend/docs/event-feeds.md#admin-only-delivery-history).
- Admin access comes from the session's `isAdmin`, with server authorization still
  authoritative. Preserve drafts on version conflicts, reconcile uncertain saves
  by reading, and clear protected drafts on identity changes. Never persist webhook
  secrets in browser storage or logs. See [feed administration](docs/feed-administration.md).
- Backend `cooldownHours` is configurable (0–168, default 5), not a universal five-hour
  interval. Admin controls and subscription messages consume the existing policy;
  missing response values stay unknown. Blank edits preserve the server value. See
  [cooldown integration](docs/feed-cooldown-integration.md). A connected destination
  or acknowledgement is not delivery proof.
- League membership uses session-derived `/leagues/{id}/registration`, requiring
  verified Start.gg linking for joining. The retired account-creating endpoint must
  not be revived. Backend `99e7e06` delivers authoritative published standings;
  rollout record `875f2ba` and the
  [published standings handoff](../Sengoku-Backend/docs/frontend-standings-handoff.md)
  supersede the historical [batch-seven proposal](docs/batch-seven-backend-scoring-handoff.md).
  Use public GET `/leagues/{id}/standings`, preserving server order, scores, ranks,
  counts, counted tournament IDs and per-game deltas. Do not pass `topN`, aggregate
  legacy result rows, fall back to the old endpoint, or make Refresh standings a
  publication write. Distinguish unpublished, published-empty, pending with a last
  publication, baseline null changes and unranked cleared rows. A null game ID is
  its own unassigned group. Frontend cutover is implemented with unit, synthetic
  browser and read-only QA browser checks. The QA check used a local frontend;
  frontend deployment and production-origin acceptance remain separate. See
  [league read contracts](docs/league-read-contracts.md) and
  [frontend acceptance](docs/league-standings-acceptance.md) for current evidence.
- League details keeps a compact metadata header above Schedule and Standings.
  The latest owner request stacks both panels at full available width on every
  screen size: Schedule above Standings. Their content scroll areas use fixed
  heights of 280px for Schedule and 500px for Standings; at viewport widths of
  600px or less, use 480px and 640px respectively. The latest sizing should reveal
  three dated tournaments and the first five standings rows when available; this
  takes precedence over fitting both complete panels into one 900px-high viewport.
  Keep section titles and refresh controls outside those areas and
  preserve keyboard access to vertical/horizontal scrolling. Each bounded content
  area owns both scroll axes, with sticky table headers and its horizontal scrollbar
  at the panel bottom; do not nest horizontal scrollers below a long table. The schedule shows
  only rows with a valid assigned bracket `startTime`; omit undated/invalid rows,
  retain dated past events, and never substitute result-update or season dates.
  Keep publication status/revision/time visible and move longer policy, baseline
  and score-change explanations behind the keyboard-accessible Scoring details
  disclosure. Its summary retains the returned result limit and Baseline marker;
  do not remove the contract explanations or let them hide the initial player rows.
  This is presentation filtering only, not a scoring or backend contract change.
- Reuse `shared/game-catalogue.ts` for presentation, `date-only.ts` for season
  calendar days and `utc-date.ts` for instants. Do not fabricate unknown dates,
  game identities, supported feed options or per-game score changes.

## Junes integration boundary

- [TV_FGC Admin](docs/tv-fgc-delayed-brackets.md#hosted-release-order) at
  `/admin/tv-fgc` is restricted to signed-in administrators on the exact
  `https://battleledger.io` origin with the approved Provider. Keep the
  development proxy on loopback only. Reuse Provider session and CSRF
  for `/api/admin/junes/operations`. Recheck the same account after CSRF
  before any operator POST, including a preview. Keep
  decisions, previews and reasons private. Recover uncertain writes by
  request ID. Never submit a plan without a fresh review and explicit
  confirmation. The [two-viewer check](docs/tv-fgc-delayed-brackets.md#connected-two-viewer-check)
  passed locally with simulated media. Verify both deployed viewers
  before hosted activation. Never test with real schedule changes.

- Junes owns broadcast discovery, verification and the VIP registry. Public
  `/api/tv/channels`, editions and live reads are separate from Provider account
  APIs and use no cookie credentials. Editions and weekly VIP windows are not
  proof of liveness; render only server-returned eligible live results.
- The VIP editor is at `/admin/vip-sources`, with Admin navigation and existing
  session/CSRF. See [frontend VIP integration](docs/vip-source-admin-integration.md)
  for catalogue-origin setup and verification limits. Its Provider GET/PUT contract is in
  Backend `docs/vip-admin-integration.md` and Junes `docs/vip-admin-handoff.md`.
  Reuse `UserService` and Admin checks; create at version 0, edit at returned version,
  disable with a full PUT, reconcile 409/uncertain saves, and never invent DELETE.
  Never expose `X-Junes-Admin-Key` or call the internal gateway from the browser.
- Only administrators add or manage VIP sources. Other users submit a separate
  data-add request for their Twitch or YouTube channel, for administrator review.
  Submitting a request does not create/enable a source or grant VIP status. No
  approved submission/review API or request form exists yet; see the
  [channel-request handoff](docs/vip-source-request-handoff.md). Do not expose the
  admin editor to regular users or send their requests to its PUT endpoint.
- Keep Junes game IDs distinct from Twitch categories and YouTube channel/video
  IDs. VIP enablement does not approve every broadcast. Dated program approval and
  fresh provider/game/content evidence are separate server-owned requirements.
- The Junes `f8ef462` deployment record predates the December 13 pilot.
  Recheck Junes `docs/worker-azure-deployment.md` for the current hosts.
  Staging a source does not authorize activation. Do not repeat one-time airings.
- SignalR and program-management forms remain deferred.
  Media ownership is still a staged shadow transfer; frontend tasks cannot remove
  legacy fields or authorize the ownership cutover.
- The connected public page at `/watch-guide` uses the Junes QA origin in the
  production build. Home and navigation open this route. Channel identities come
  from the same enabled catalogue as the VIP game picker. The only current
  programming authority is `GET /api/tv/channels/{gameId}/guide`. Never race
  `/live` against it or infer airtimes. Preserve every enabled row. Use the
  returned selection, validated identities and one visible official player.
  Start muted. An explicit channel choice requests sound unless the viewer
  muted it during this visit. Retry a blocked audible start muted once, then
  offer Play. Keep native pause, captions, quality and volume available. Keep
  the cable footer compact and show provider links only for recovery.
  Wait for YouTube's CUED state before starting a replay. Keep state 5 (cued),
  error 5 (HTML5 playback failure) and autoplay denial distinct. The opt-in QA
  playback check must measure progress without clicking Play. Compare failures
  with a regular browser during an approved slot before diagnosing the provider.
  Use Junes server time plus monotonic elapsed time for replay tune-in, resume
  and persistent drift correction. For clipped recordings, the clock starts
  at `sourceStartsAt ?? startsAt`. Never seek live. Restore only the last
  successfully played game ID if it still has programming, including an
  active owner's reserved standby. Only count down to a published recording
  outside protected intervals.
  Respect replay offsets including zero, withdrawals at the same version, hidden
  tabs, expiry and read failures. Recovery links require a valid selection.
  See [TV_FGC completion handoff](docs/watch-guide-integration-handoff.md) for
  current contracts, owner requests and evidence limits. Junes architecture/foundation and the linked
  Channel Surfer assessment define behavior, not an approved visual layout. See
  [design context](docs/current-integration-context.md#tv_fgc-design-review--december-6).
  The owner's latest layout puts the selected stream above a persistent lineup of
  game-specific channels (e.g. Tekken, City of the Wolves, Avatar Legends). The stream
  defaults to 66% of the available viewing height. Users adjust it with the
  slider or pointer/keyboard divider. Keep the full lineup in page flow at
  every stream size, including the maximum. The page scrolls vertically.
  Narrow screens retain horizontal schedule scrolling with pinned channel
  names. Keep each game's identity independent of its broadcasters. The December 12
  [Junes handoff](../Sengoku-Junes/docs/watch-guide-replay-handoff.md) includes
  live tournaments, curated live podcasts and scheduled tournament replays.
- The [December 13 exclusive rule](docs/watch-guide-integration-handoff.md#exclusive-live-windows)
  supersedes earlier instructions to fill a late start or early exit with a
  replay. Apply it to every channel and pop-out. Lock today's schedule at
  midnight in `America/New_York`, keep the following six dates as drafts
  and display local airtimes. Weekly `plannedLive` and guide `liveWindow`
  protect the entire interval, start inclusive and end exclusive. Keep the
  owner's title on the timeline, details and player. Play only the matching
  verified live source, including commentary and breaks. On lost proof
  stop playback and show reserved standby. Never substitute a different
  source, recording or countdown. Only a fresh guide may start or restore
  playback, including at the end of a lock. See the
  [timeline handoff](docs/watch-guide-timeline-handoff.md#exclusive-programming).
- The [December 18 missed-start exception](docs/watch-guide-missed-start.md)
  applies only when Junes explicitly authorizes backup coverage for a slot
  the original has never claimed. Both viewers now use
  `/guide?missedStart=1&corrections=2`.
  Preserve the original listing and the highest revision through the slot.
  After a live backup is pinned, only the original can replace it. Once the
  original claims the slot, keep its exclusive protection through the end.
- Apply the [Junes correction contract](../Sengoku-Junes/docs/operator-controls.md#frontend-playback)
  independently per game. Reconcile each whole operator version before checking
  overlaps. Preserve exact bounds, owner identity and source restrictions through
  the greatest expiry in each chain. A week, peer message or stored correction
  cannot authorize playback. Stop on a halt or contradictory chain and await a
  fresh guide. Never turn a missing corrections field into a release of a known lock.
- Preserve [paced public reads](docs/watch-guide-integration-handoff.md#frontend-request-controls).
  Refresh selected, visible and open-detail games, defer offscreen work,
  reuse valid weekly snapshots and honor shared cooldowns. Keep synthetic
  capacity checks separate from actual deployed traffic and provider evidence.
- The [pop-out](docs/watch-guide-integration-handoff.md#pop-out-player) uses
  the same official player and Junes contract at `/watch-guide/popout/:gameId`.
  Allow one player per guide. Verify the game against the enabled catalogue,
  poll only its guide in the compact window, and recheck before playing on
  return. Both windows stop requests and playback when individually hidden.
- The first [TV_FGC design draft](docs/watch-guide-design-draft.md) lives at
  `/watch-guide/preview`. The owner selected blue cable-guide styling with arcade
  accents. Its local fixture roster, display channel numbers and sample time slots
  are explicitly fictional presentation data, not an API contract or an approved
  live lineup. Do not turn the preview into a production fallback or infer live
  status from its sample clock. Category highlighting preserves every game row.
  Selecting a listing changes the stream preview; program details are a separate
  action. Native fullscreen expands the preview with explicit unsupported/error
  states; no broadcast is connected. Preserve media aspect ratio with letterboxing
  when needed at every split and in fullscreen. Connected provider embeds require
  appropriate fullscreen iframe/Permissions Policy support and real playback
  verification; preview fullscreen tests do not establish that integration.

## Frontend verification commands and environments

- Select a Node version supported by `package.json` (Node 26 matches `.nvmrc`).
  Relevant frontend checks: `npm run test:unit`, `npm run test:e2e:bracket`,
  `npx tsc -p e2e/tsconfig.json`, and `npm run build`. Run checks appropriate to
  the change; documentation-only work does not establish new runtime acceptance.
- Development uses `proxy.development.cjs` with the existing `/api` loopback
  settings from `proxy.local.json` and anonymous GET-only `/junes` reads for
  channels and guides. Never forward local headers or cookies to Junes.
  `npm run test:e2e:watch-guide` and `npm run test:e2e:vip` are synthetic.
  `npm run test:e2e:watch-guide-qa` reads the public guide on port 4284.
  Only set `WATCH_GUIDE_REPLAY_GAME` during approved YouTube replay acceptance.
  This is not a production CORS test. Production builds still target the QA Provider
  in `environment-api.prod.ts`; do not assume the filename implies production data.
- The bracket browser suite uses synthetic responses and owns port 4275. Local
  integration owns frontend port 4200 and requires an already authorized isolated
  backend. The opt-in live Start.gg suite owns 4201 and creates disposable data;
  never point those write/fault workflows at QA. The separate QA-read suite uses an
  existing QA-backed frontend on 4201 and only reads a supplied public watch.
- Consult [local browser testing](docs/local-browser-testing.md) and
  [snapshot testing](docs/bracket-runner-snapshots.md) for prerequisites. Do not
  start sibling services or change targets simply to make tests pass.
