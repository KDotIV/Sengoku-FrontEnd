# Desktop space usage and card styling

December 6, 2026. The owner approved the broader page-width changes, subsequent
Event Feeds and BracketRunner refinements, and their release through the existing
frontend pipeline. The local verification evidence is recorded below; deployment
results belong to the corresponding CI run. Watch Guide integration requirements are
documented separately in [the completion handoff](watch-guide-integration-handoff.md).

## Cause and adjustment

The shared `app-root > main` had a 1280px maximum width and a fixed left margin
beside the navigation rail. Extra desktop space therefore accumulated on the right.
At 1920px, main began at x=278 and ended at x=1558, leaving a 362px right gap.

Main now fills the available width with the existing 28px trailing gutter. At
1920px it is 1614px wide; at 2560px it is 2254px wide. The navigation rail and its
760px mobile breakpoint remain. Navigation text can wrap, controls remain bounded,
and vertical rail scrolling remains available. Horizontal rail overflow is hidden
after fixing text sizing, avoiding a decorative/subpixel horizontal scrollbar.

Removed redundant outer caps from Watch Guide (1280px), Event Feeds and both admin
workspaces (1500px), and the league catalogue/details (1200px). The initial width
pass preserved colors, typography, program data, forms, actions and account/API
behavior. The later card-art refinements are described below.

## Page review inventory

| Pages | Intended width behavior |
| --- | --- |
| Home | Three feature columns and Watch Guide card fill the workspace; welcome/body copy retains readable bounds |
| Watch Guide | Stream and schedule fill the workspace; adjustable vertical split, contained artwork and bounded information dialog remain |
| TournamentFinder, Co-Ops | Existing results/table layouts gain available space; filters and internal scrolling remain |
| Event Feeds | Compact 280–320px left column aligns search, game filter and selected-feed details; Curated feeds occupy the wider right side as responsive cards. Narrow screens show filters, cards, then details |
| Feed administration, VIP Sources | Existing list/editor workspace expands; form groups and actions remain unchanged |
| Leaderboards, league details | Tables and schedule use the available width with existing overflow wrappers |
| BracketRunner snapshot | Snapshot controls/share link grow with desktop space, with the tracked dossier aligned in the slightly wider right column. Competitor Path follows at full width with three layered trading cards sized to their content; game artwork and event counts stay visible while placements/dates expand under Player history. Narrow screens stack the top panels and retain one mobile opponent |
| BracketRunner lookup/imports | Workspace follows the shell; lookup retains its 780px readable form limit |
| Sign in, registration, account, league registration | Existing centered 680px/760px form bounds remain within the wider workspace |

## Review artifacts and evidence boundary

The initial review gallery compared 1920x1080 baselines with updated captures at
1366px, 1920px, 2560px and 390px. Those temporary captures were cleared by the
browser suite's output cleanup after the owner's review. The latest focused
Event Feeds and BracketRunner previews are under `tmp/visual-review/index.html`,
outside the test runner's output directory. Screenshots and temporary browser
checks are ignored local artifacts, not committed product assets or live
Backend/Junes evidence. Use a distinct `--output` directory for future test runs
when retaining artifacts in `test-results`.

Sixteen representative route states were captured, including populated tables,
an active BracketRunner snapshot and the VIP editor. Each was measured at four
viewport widths: all 64 Chrome measurements had no document/body horizontal
overflow, with a 28px desktop right gutter (within subpixel rounding). The production
build passed with the existing component CSS size warnings; whitespace checks passed.
This covers the page layouts, not every form step, error, data
combination or browser engine. No production service was contacted or data written.

The owner's subsequent review accepted the other pages and requested the two
refinements above. The production build, E2E TypeScript check and all 13 existing
synthetic BracketRunner browser tests passed after these refinements, including
the subsequent competitor-card compaction. Five focused player-card unit tests
also passed; browser coverage verifies that expanding one history does not stretch
neighbouring cards. The build
reports component CSS size warnings, including Event Feeds, with no budget errors.
The refinement checks do not establish live API or backend acceptance.

The final focused gallery contains 12 Event Feeds and 24 BracketRunner screenshots
across 390px, 1366px, 1920px and 2560px. All 36 synthetic states had no document/body
horizontal overflow or unexpected API/mutation requests. BracketRunner's gallery
retains the earlier tall cards for before/after comparison. The local-integration
test was updated to open Player history before measuring its text, but was not run
against a backend during this styling task.

## Subsequent trading-card refinement

The owner requested more width for the snapshot link and a trading-card treatment
based on a supplied visual reference. At 1920px, the controls now occupy about
724.5px and the tracked summary 869.5px, compared with the earlier 300px control
column. Competitor cards use overlapping gold-framed name/matchup panels and
bundled game artwork. Badges identify games by exact catalogue ID and show actual
singles-event counts; no skill ratings or rarity values are derived.

The updated BracketRunner gallery preserves the compact-card comparison and covers
six states at 320px, 390px, 1366px, 1920px and 2560px, plus mobile long-name views.
All five synthetic visual checks passed without horizontal overflow, obscured names
or history controls, unexpected API calls or writes. The production build, E2E
TypeScript check, all 13 BracketRunner browser tests and eight focused player-card/
game-badge unit tests passed. Existing CSS warning thresholds remain; no error
budget was raised. These remain frontend checks, not new live-data acceptance.

## Event Feed game banners

After completing BracketRunner, catalogue and My Subscriptions cards gained 76px
softly blended game-art banners. Each banner uses up to three distinct local
catalogue images selected by the feed's exact `filter.gameIds`. Unknown games,
provider-only images and failed image loads retain a neutral decorative strip.
Provider game names, regions, enabled/connection status and all actions remain
visible; artwork is hidden from assistive technology and adds no focus target.
The selected-feed setup panel remains compact. Banners describe game filters,
not confirmed future events, and introduce no API or subscription contract change.

The final production build, eleven focused feed/banner unit tests and both existing
synthetic feed browser tests passed. The latter exercise cooldown administration
and subscription messaging; simulated writes are intercepted by test fixtures.
The dedicated visual review separately checks filtering, keyboard order, selected
feeds, subscriptions, multi-game artwork and unavailable-image fallback.
All five visual checks passed across 15 screenshots at 320px, 390px, 1366px,
1920px and 2560px, without horizontal overflow, unexpected API calls or writes.
The gallery explicitly labels the unknown-game and deliberately failed-image
examples. BracketRunner's completed comparison gallery remains unchanged.
