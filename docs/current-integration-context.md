# Current integration context

## December 27 release map

These revisions distinguish the source branches reviewed on December 27,
2026 from the latest deployment evidence in each team's handoff.

| Repository | Source reviewed | Verified scope |
| --- | --- | --- |
| Frontend | `main` at `ac2d9f5` before this refresh | [Cleanup safeguards](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/52167468388) changed only `AGENTS.md`. [Both viewers](tv-fgc-delayed-brackets.md#viewer-release-receipt-december-20-utc) shipped in `1deef51`, then [TV_FGC Admin](tv-fgc-delayed-brackets.md#admin-activation-december-20-utc) in `ca546c4`. BattleLedger uses the QA services. |
| Junes | `main` at `f37d0ff` | December 20 [network monitoring](../../Sengoku-Junes/docs/audience-monitoring.md#aud-04-release-december-20) release `04f0775`. December 21 Worker `8597f75` added [bracket admission](../../Sengoku-Junes/docs/tournament-inventory.md#bracket-admission) on QA schema 024. The later cleanup instructions do not change the public contract. |
| Backend | `master` at `3a54ce3` after [PR #50](https://github.com/KDotIV/Sengoku-Backend/pull/50) | [Provider](https://github.com/KDotIV/Sengoku-Backend/actions/runs/52168531372) and [Dispatcher](https://github.com/KDotIV/Sengoku-Backend/actions/runs/52168531384) passed deployment and readiness checks. Snapshot publication runs separately. |

**Backend snapshot recovery.** The [PR #49 capture](https://github.com/KDotIV/Sengoku-Backend/actions/runs/50863581437/job/156994778265)
failed after both hosts deployed `f87e4a8`. Backend verified the QA 024
reader grants and tested the [v19 policy package](https://github.com/KDotIV/Sengoku-Backend/blob/3a54ce366d1ac4c9c6eb6302933591360048ce79/docs/local-database-artifacts.md#junes-024-snapshot-policy)
with a PostgreSQL 18 restore of sanitized 023 data and synthetic 024 checks.
PR #50 merged that pin and policy at 20:41 UTC. By 20:55 UTC the
[first fresh 024 snapshot job](https://github.com/KDotIV/Sengoku-Backend/actions/runs/52169354174/job/161322258732)
had passed capture, sanitization, publication and download verification.
Backend owns independent restore verification and the new pin. Do not
rerun the old capture, migration or history import. Local Admin exercises
use separate disposable fixtures.

Start with [MVP priorities](mvp-priorities.md), [TV_FGC playback](watch-guide-integration-handoff.md)
and the [monitoring tracker](audience-monitoring-plan.md). Older pilot
dates, holds and deployment records below describe those checks only.

## December 6–12 historical baseline

**December 12 update.** [Azure deployed frontend `3767261`](watch-guide-integration-handoff.md#december-12-pilot-baseline)
with the application from `0f20cf2`. [Junes' local measurements](junes-request-limits-handoff.md)
show shared-IP crossings. Junes confirmed `Enforce` on QA API `3b63bea`.
The [frontend QA preview](watch-guide-integration-handoff.md#qa-preview-and-api-access)
served the same bundles but could not read either API through CORS. Azure removed it after merge.
Keep BattleLedger as the [single standing frontend](mvp-priorities.md#single-frontend-and-production-release)
and defer production origin and cookie verification to release.
Worker `f9599ae` is armed for [continuous QA](../../Sengoku-Junes/docs/continuous-programming.md),
starting with [Sunday's 3 PM EST preflight](watch-guide-sunday-pilot.md)
and including the [December 14 Twitch pilot](watch-guide-twitch-pilot.md).
See [MVP priorities](mvp-priorities.md) for outstanding checks. These records
supersede the older preview, replay, Junes configuration and feed authorization
observations below.

The original source/handoff assessment below is historical, not a deployment or
runtime certification. Read alongside [AGENTS.md](../AGENTS.md). Subsequent frontend
updates are explicitly identified, including the published-standings implementation
and its [acceptance record](league-standings-acceptance.md). The original review did
not change application code, sibling repositories, services, configuration, databases
or external accounts. Existing Junes working-tree edits were left untouched.

## Reviewed revisions and reading order

All three checkouts are siblings under `C:\Users\Brwnber\source\repos` on this
workstation. Historical `C:\Users\fiend\source` references describe another workstation.

| Repository | Reviewed HEAD | Context |
| --- | --- | --- |
| Sengoku-FrontEnd | `813cb93` | December 5 merge of completed history and final carousel/compact-summary work |
| Sengoku-Backend | `190fa9b` | December 6 VIP proxy/Postman/required-definition fields; includes accepted completed-history commit `4405c3f` |
| Sengoku-Junes | `c317e34` | December 6 private content-eligibility assets; follows implementation `f479859` |

**TV_FGC completion recheck, later December 6:** frontend `3471501`, Backend
`4002d572`, Junes `738b743`. Backend has unrelated working-tree league/tooling edits;
Junes has pending instruction/documentation and token-provider edits. None were
changed. The committed Junes public-origin, schema-5 and authenticated registry-read
records supersede the earlier unavailable-origin/schema-4 observations below. This
recheck read source and handoffs, not deployed services. See the
[completion handoff](watch-guide-integration-handoff.md) for current dependencies.

**Published standings recheck, later December 6:** frontend integration starts from
`4b6351d`; Backend HEAD is `875f2ba`, whose rollout record documents Provider and
Dispatcher running `99e7e06`. The backend-owned
[frontend standings handoff](../../Sengoku-Backend/docs/frontend-standings-handoff.md)
was present as an untracked delivered document in that checkout; its DTO matches
the committed runtime source. Unrelated Backend working-tree edits remain untouched.
This supersedes the old unimplemented-scoring assessment below. Frontend cutover
is implemented in the working tree with unit, synthetic browser and read-only QA
browser checks. QA used a local frontend; deployment is not claimed. See
[frontend standings acceptance](league-standings-acceptance.md).

Source presence, accepted integration, and deployment are different claims. Recheck
HEAD, working-tree state, handoff revisions and deployment evidence before future work.
An old note saying the primary Backend checkout is at `0b1843d` is historical now.

Primary references (paths are relative to this frontend checkout's `docs` directory):

- [Backend registration/BracketRunner](../../Sengoku-Backend/docs/registration-bracket-runner-integration.md),
  [processing/caching](../../Sengoku-Backend/docs/bracket-processing.md), and
  [account authentication](../../Sengoku-Backend/docs/account-authentication.md).
- [Frontend snapshot behavior](bracket-runner-snapshots.md),
  [live and QA evidence](bracket-runner-live-startgg-handoff.md), and
  [pending matchup context](bracket-runner-matchup-context-handoff.md).
- [Backend feeds](../../Sengoku-Backend/docs/event-feeds.md),
  [legacy league authorization](../../Sengoku-Backend/docs/legacy-league-authorization.md),
  [frontend batch-six review](backend-handoff-gap-review.md), and
  [published standings handoff](../../Sengoku-Backend/docs/frontend-standings-handoff.md),
  [authoritative scoring specification](../../Sengoku-Backend/docs/league-scoring.md),
  and the [historical scoring proposal](batch-seven-backend-scoring-handoff.md).
- [Backend VIP browser contract](../../Sengoku-Backend/docs/vip-admin-integration.md) and
  [Junes VIP handoff](../../Sengoku-Junes/docs/vip-admin-handoff.md).
- [Junes content eligibility](../../Sengoku-Junes/docs/content-eligibility.md),
  [Worker deployment record](../../Sengoku-Junes/docs/worker-azure-deployment.md),
  [public API foundation](../../Sengoku-Junes/docs/backend-foundation.md),
  [discovery](../../Sengoku-Junes/docs/stream-discovery.md),
  [media transfer](../../Sengoku-Junes/docs/metadata-ownership-handoff.md), and
  [package handoff](../../Sengoku-Junes/docs/sengoku-backend-handoff.md).

Backend's `frontend-handoff-2026-11-27.md` compared frontend `25409af` with Backend
`1d292c4`. Its missing-feeds backlog is not the current frontend state. Old copied
October handoffs in this frontend's ignored files are not the latest contract.
Some Junes foundation/discovery prose still says schema 004 or proxy pending;
newer content-eligibility, VIP and deployment sections supersede those statements.
Backend VIP rollout prose referring to Junes rc.2/schema 004 describes that proxy
increment, not the prerequisites for deploying Junes' newest schema-005 builds.

## What changed in the frontend

| Commits | Delivered behavior |
| --- | --- |
| `e28f600` (October) | Account creation, optional verified Start.gg linking, session/CSRF and legacy bracket imports; retain these account flows |
| `fc1a25f`, `5498534` (November 27) | Routed feeds, Discord webhook-first subscriptions/history, capability-controlled OAuth, Admin feed/calendar editors, optimistic-concurrency recovery, league membership and shared game catalogue |
| `50d9dc0` (November 27) | League read contracts, separate per-section request states, calendar-day handling, per-game result aggregation and local browser coverage |
| `ef70989` (December 5) | Main BracketRunner becomes tournament/player snapshot lookup, stable public sharing and refresh lifecycle; legacy flow moves to imports |
| `719841d` (December 5) | Accepted completed-run history plus recorded actual Start.gg/Provider/browser acceptance |
| `a99f11e`, merged in `813cb93` | Portrait dossier/Blended row carousel, compact tracked summary, mobile navigation, complete-vs-null history correction and public QA-watch evidence |

The current routes in `src/app/app.routes.ts` are the authority:

- `/bracket-runner`: visible tournament/event URL and player inputs. Exact gamerTag or
  external Start.gg ID is supported. Any signed-in account can look up/generate;
  linking is not required. Signed-out visitors see the preview and account links.
- `/bracket-runner/:watchId`: anonymous saved-snapshot read and reload. Generation
  and explicit refresh use session/CSRF; GET never triggers upstream generation.
- `/bracket-runner/imports`: prior stored-path search and verified-account import,
  using `PlayerBracketService`. Do not merge its DTOs/authorization into snapshots.
- `/feeds` and `/feeds/admin`: subscription management and Admin definitions/calendar.
- `/leaderboards`, `/leaderboards/:leagueId`, and `/leaderboards/:leagueId/register`:
  public catalogue/details and session-derived, verified-link membership.

This supersedes the October name-or-slug-only/main-page requirements: external
player IDs are now an explicitly supported snapshot lookup mode. Duplicate names
and multiple events require selection; local account IDs are not external IDs.

The accepted layout remains full-width tracked dossier, three opponent cards on
desktop, one vertically navigated compact card on mobile, top games visible and
placements behind Player history. Completed sets preserve rematches/reset entries;
`Complete` plus an actual array alone confirms captured history. Do not infer next
opponents from finished runs, or missing rounds/prefixes from arbitrary strings.

## Verified gaps and follow-ups

### Feed cooldown integration

**Subsequent frontend update, December 6:** the gap identified below is now implemented in admin controls, typed models, conflict review and subscription messages. The following paragraphs preserve the original assessment; see [the completion/deployment handoff](feed-cooldown-integration.md) for current behavior and verification.

Backend `357be53` added optional `cooldownHours` (0–168) to feed creation/update
and effective values to definition/subscription responses. Five is the create
default; zero removes the extra cooldown; omission/null on update preserves the
existing value. Source: Backend `docs/event-feeds.md` at reviewed HEAD.

Frontend `feeds.models.ts` does not consume that field. Subscription copy in
`feed-subscription.component.html` and Admin copy in
`admin/admin-feed-editor.component.html` still promise five hours, with a unit test
asserting that text. The old client does not reset saved cooldowns, but its copy
can misrepresent the actual policy and the Admin editor cannot configure it.

Follow-up acceptance: typed response/request support; render the effective value
including zero; validate 0–168 in Admin controls; retain existing expected-version
and uncertain-write recovery; test default/omitted/update/zero/nondefault cases.
Do not invent an exact delivery ETA. This review documents the mismatch only.

### League scoring authority

Backend `99e7e06` implements the authoritative publisher and public
`GET /api/leagues/{leagueId}/standings`. Backend `875f2ba` records the verified QA
rollout, including 14 initial baselines, public readback, no-op stability and worker
refresh. Those are backend-owner observations, not frontend acceptance repeated by
this source review. Database definitions and migrations remain privately owned.

The accepted aggregate DTO is separate from legacy result rows. The frontend
cutover consumes server totals, ranks, included-result counts, counted tournament
IDs, per-game changes, policy and publication metadata without recalculation.
Whole-league compatibility sums never supply a game change/rank. Preserve server
player order, null unassigned-game IDs, baseline null deltas and cleared unranked
rows; distinguish awaiting publication, published empty and pending updates with
last committed data. Refresh is a GET-only reread, not an Admin publication command.

The [league read contract](league-read-contracts.md) records the frontend work and
acceptance boundary. The working-tree cutover has passed unit and synthetic browser
checks; read-only QA browser acceptance confirms populated `333404` and published-empty
`404590` on desktop/mobile, including GET-only refresh and recovery after an injected
503. It used a local frontend, so no new frontend deployment is certified.
See [frontend standings acceptance](league-standings-acceptance.md) for actual results.
Never point local write/fault fixtures at QA or start sibling services to fill an
acceptance gap without explicit scope.

### Bracket context and performance

Structured dossier prefixes, candidate current rounds, potential meeting rounds
and prerequisite opponents remain the [matchup handoff](bracket-runner-matchup-context-handoff.md).
Lookup already supplies an optional prefix; public dossier cards do not. Keep the
approved fallback copy until the additive snapshot contract is published.

The latest commit requests faster repeat lookups. There is already a ten-watch
frontend memory cache and bounded selection recovery in session storage. Backend
already owns database watches/leases and shared per-player card caching (documented
default history TTL six hours). Measure lookup versus capture/card-cache behavior
before treating this as missing caching or adding persistence/freshness rules.
No performance measurement or new cache was implemented during this assessment.

### Junes public display and VIP administration

**Subsequent frontend update, December 6:** the VIP source editor is implemented at
`/admin/vip-sources`; Junes `738b743` supplies its QA API origin, while frontend
environment values remain empty. The following inventory at `813cb93` is historical.
See [VIP implementation and handoff](vip-source-admin-integration.md).

**Owner access clarification:** VIP creation/management is Admin-only. Other users
will submit Twitch/YouTube channels through a separate data-add request form for
admin review. No existing request API/form was found; the concrete gap and proposed
acceptance criteria are in [the channel-request handoff](vip-source-request-handoff.md).

No Junes TV client, VIP form or route is present in frontend `src` at `813cb93`.
The existing public Junes reads are channels, channel editions and channel live
results. They are read-only and use no cookie credentials. Editions are catalog
metadata; live results are provider-verified, game-assigned, eligible observations.
Keep pagination windows fixed and use returned continuation values; do not infer
liveness from dates, source windows, titles, or channel existence.

Provider's accepted VIP interface is Admin/session GET `/api/admin/vip-sources`
and Admin/session/CSRF PUT `/api/admin/vip-sources/{key}`. No DELETE exists.
Creates use version 0; edits/disable send the full definition and current version.
Required false/zero fields must remain explicit. Preserve drafts on 409 and read
before retrying uncertain saves. Use Junes enabled game IDs, not Twitch categories.
The browser must never receive the internal gateway key or supply user/role headers.
A future form must reuse `UserService` and the existing account destinations.

Junes owns registry scheduling and stream verification. Enabling a VIP does not
approve all its content: latest source also requires fresh active-set evidence or
a reviewed dated tournament/podcast program. Program management, full guide
snapshots, SignalR, EventSub, connected broadcast playback and replays remain separate future work.
No form or rollout was requested or implemented by this context assessment.

### TV_FGC design review — December 6

At the initial review, the owner confirmed that the public Junes API URL was not
ready. The subsequent VIP editor implementation leaves `junesApiUrl` empty; it does
not determine the design of the public TV_FGC page. At that point there was no
TV_FGC route or approved visual specification. The preview additions below
supersede that UI inventory; a live/editions client, connected broadcast player and
SignalR client are still absent.

**Subsequent design draft:** the owner requested a retro TV Guide/cable-menu
direction and selected blue cable-guide styling with arcade accents. A local,
explicitly fictional preview now exists at `/watch-guide/preview`; it adds no
broadcast client or live embed. See [the design draft](watch-guide-design-draft.md).
The owner subsequently approved discoverability through **TV_FGC Preview** in
the main navigation and a home-page feature below the existing three columns; both
link to that same preview route and retain the fictional-data boundary.
The [completion handoff](watch-guide-integration-handoff.md) now separates available
live-read contracts, missing timed program data, ordinary-user requests and remaining
frontend playback work. Junes' pilot includes Avatar Legends while the design fixture
includes Smash Ultimate; use the enabled public catalogue for real channels rather
than promoting the fixture into a roster decision.

Reviewed Junes [architecture](../../Sengoku-Junes/docs/architecture.md),
[backend foundation](../../Sengoku-Junes/docs/backend-foundation.md), and the linked
[Channel Surfer assessment](https://chatgpt.com/space/page_225bf69cc7188191826df3f414d495c0).
These define architectural behavior, not a wireframe or visual style. The Channel
Surfer assessment describes timed YouTube playlists and official embeds; its
recorded-program mechanism is not proof of current tournament broadcasting.

**Initial owner clarification, December 6:** TV_FGC has a static lineup
of game-specific channels. A Tekken channel contains Tekken tournaments, podcasts
and content; City of the Wolves and Smash Ultimate retain their own channels and
programming. The initial interpretation excluded a dominant player. The later
explicit layout direction below supersedes that restriction while retaining the
persistent channel identities, rather than a transient broadcaster list.

**Latest owner refinement, December 6:** the selected stream occupies most of the
viewing area above the guide. `WatchViewingLayoutComponent` defaults to a 66% stream
share and exposes a native slider plus a draggable, keyboard-operable horizontal
divider to adjust the vertical split. Both panes retain minimum heights; the lower
guide scrolls internally, retains all eight fictional game rows, and preserves
channel labels on narrow screens. A reset restores the default share. Selecting a
listing changes the upper stream preview; its separate Program info action opens
the details dialog. Blue cable-guide styling and arcade accents remain the selected
visual direction. Autoplay and actual provider playback are not established.

`WatchStreamViewComponent` uses native fullscreen for the selected preview, observes
the browser's actual fullscreen state, and provides exit, unsupported-browser and
rejected-request states. This is a fictional standby scene, not connected video.
Preserve media aspect ratio and letterbox unused space as the split or fullscreen
dimensions change; do not stretch or crop the eventual stream to fill the pane.
Future provider embeds need appropriate fullscreen iframe/Permissions Policy
permissions and separate real-player verification.

Five dedicated browser checks passed for persistent channels/category highlighting,
selection/details/keyboard navigation, 390px internal scrolling, split adjustment
by slider/keyboard/pointer, and native preview fullscreen with simulated rejection
recovery. These fixture-only results do not establish Junes readiness or playback.
The draft has component CSS budget warnings, including stream and guide styles;
see the [design draft validation](watch-guide-design-draft.md#validation) for the
build and visual-review evidence boundary.

The existing backend first-release scope is live tournaments and curated live
podcasts; recorded/replay programming remains a separate contract dependency for
the broader content vision. Keep upcoming edition dates, expected VIP monitoring
windows and verified broadcasting visibly distinct. Expired/unknown verification
needs an honest stale or unavailable state. A precise TV timeline needs actual
segment times; do not draw confirmed now/next slots from tournament dates. A static
channel roster must not become fabricated live content or invented game IDs.

Current public contracts expose channel definitions, editions and eligible live
results. Versioned now/next snapshots, ETags, SignalR, major broadcast segments and
replay scheduling remain planned. Some older foundation/architecture paragraphs
still call the Provider proxy pending or describe fewer public routes; newer status
sections and the VIP handoff take precedence. Design fixtures must be labeled as
synthetic and must not introduce assumed runtime DTOs.

## Junes deployment and ownership limits

Junes `738b743` now records QA API and Worker running source `873f71d`, schema 005
and content-eligibility grants from private DatabaseAssets `1.0.0-rc.3`, with healthy
readiness. This supersedes the earlier schema-4 deployment observation. The recorded
state still has provider polling disabled, zero sources/VIPs and no broadcast
observations; disabled polling has not applied repository source policy revision 3.
Readiness is not live guide or playback evidence.

The same committed handoff publishes QA origin
`https://sengoku-junes-api-qa.azurewebsites.net` and records eight-channel/CORS reads
for the agreed BattleLedger HTTPS origins. No localhost permission was added.
It also records authenticated Provider-to-Junes registry GET and revoked-session
denials. These non-browser reads do not verify persisted writes/CSRF, browser cookie
behavior or live discovery. Frontend `junesApiUrl` remains empty, and the standard
Backend local transport remains synthetic/in-memory. Source review, provider
credentials, monitoring and polling activation are separate owner-controlled gates.
The frontend recheck did not repeat those live probes or change any configuration.

Junes media ownership is still in shadow transfer. Backend catalog/event metadata
remains Backend-owned; legacy media columns remain authoritative until consumer
migration and an approved cutover. `junes.bracket_media_compat` is the transition
contract. No frontend task authorizes column removal, runtime grants or phase changes.
Shared private .NET packages are server-side dependencies, not new browser APIs.

## Verification baseline and next-run rules

The December 5 frontend handoff records 183 unit tests, 13 synthetic browser tests,
E2E TypeScript checking, a production build and a separate public QA-watch browser
check. The earlier real Start.gg application run used Can Opener/Lucky (event
1766465, external player 2954919) and recorded watch/snapshot IDs and anonymous
sharing in the [live handoff](bracket-runner-live-startgg-handoff.md). That source
also records the user-generated QA capture and the read-only QA follow-up. These
are historical results, not tests rerun on December 6 by this assessment.

Current development uses `/api` and the fixed HTTPS loopback proxy; it does not
exercise cross-origin production cookies/CORS. Production builds still target
`https://sengoku-alexandria-qa.azurewebsites.net/api`. Old advice describing direct
localhost API calls is not the current development topology.

Use supported Node/installed Chrome, and choose the appropriate verification:

| Command | Evidence boundary |
| --- | --- |
| `npm run test:unit` | Unit/service contracts |
| `npm run test:e2e:bracket` | Synthetic intercepted API; owns frontend port 4275; no Backend required |
| `npm run test:e2e:local` | Already-authorized isolated Provider/database; synthetic external transports; frontend 4200 |
| `npm run test:e2e:live-startgg` | Opt-in isolated live Start.gg harness; frontend 4201; creates disposable account/capture and uses fault injection; never QA |
| `npx playwright test --config=playwright.qa-read.config.ts` | Existing QA-backed frontend 4201 and supplied public watch; anonymous GET-only evidence |
| `npx tsc -p e2e/tsconfig.json`, `npm run build` | Type/build checks, not deployment validation |

Frontend-only scope does not authorize starting or reconfiguring sibling services
to satisfy test prerequisites. The original documentation-only review checked
source, commit ancestry, handoffs, local Markdown targets and whitespace; it did
not run runtime/provider/database checks or deploy anything. Later frontend
implementation and live-read checks are explicitly scoped in their linked
acceptance records; none authorizes sibling mutations or establishes deployment.
