# TV_FGC integration — Junes, Backend and Frontend handoff

## January 2, 2027 · External tournament review

The [four-source integration](tv-fgc-external-discovery.md) passed a local
Backend-to-Junes check with synthetic organizer records. The private review
snapshot has no route into the lineup, player, VIP registry or Admin controls.
Keep playback on the existing Junes guide.

## December 27 · Current QA handoff

- **Programming.** [Continuous QA](../../Sengoku-Junes/docs/continuous-programming.md#ongoing-qa)
  continues across all eight channels until stopped. Ignore the expired
  pilot cutoff below. A new Eastern day advances the roster. Match each
  airing by identity even if the same program title repeats.
- **Admission.** [Backend's bracket catalog](../../Sengoku-Backend/docs/junes-bracket-catalog.md)
  supplies scheduled events. [Junes 024](../../Sengoku-Junes/docs/tournament-inventory.md#bracket-admission)
  requires eight registered entrants in a single bracket or a qualifying
  prior edition of the same series and game for new tournament polling
  and reservations. A deferred scan supplies no absence evidence. Existing
  locks stay protected. The client never filters games by entrant count.
- **December 21 evidence.** Junes reported that Worker `8597f75` refreshed
  eight schedules twice with all 14 existing locks preserved. The two
  observed eligible feeds qualified directly. The series exception has
  local coverage. A later recording scan confirmed 74 of 77 recordings,
  with no excluded tournaments among 37 live reservations and no blocked
  content in 11 visible replay slots. These checks cover selection only.
- **Playback.** Use the [current timeline rules](watch-guide-timeline-handoff.md#exclusive-programming)
  and the [same-airing Firefox checklist](watch-guide-missed-start.md#next-live-observation).
  A backup already playing when both viewers open verifies playback only.
  Capture standby, the live backup and the original's return in order.
- **Operations.** The [Admin release](tv-fgc-delayed-brackets.md#admin-activation-december-20-utc)
  and [service-only QA monitoring](audience-monitoring-plan.md#release-status)
  passed their separate checks. The [Backend snapshot follow-up](current-integration-context.md#december-27-release-map)
  and [hosted capacity checks](mvp-priorities.md#request-limits-and-monitoring)
  remain open. The pilot records below are historical.

## December 19–20 · TV_FGC schedule corrections and Admin

The [local admin workflow](tv-fgc-delayed-brackets.md#local-operator-verification-december-19)
passed through Provider and Junes before the admin page was added. The
[connected browser check](tv-fgc-delayed-brackets.md#connected-admin-browser-check)
then verified both decisions, conflict handling and receipt recovery. Mark delayed
keeps the existing missed-start contract and reservation. The main
viewer and pop-out now request `/guide?missedStart=1&corrections=2` on
their normal polling cadence. Both already-open viewers applied a local
Admin schedule change on the next regular refresh while their simulated
replays continued. See the [two-viewer results and release gates](tv-fgc-delayed-brackets.md#connected-two-viewer-check)
and the [Junes contract](../../Sengoku-Junes/docs/operator-controls.md#frontend-playback).
The [hosted release order](tv-fgc-delayed-brackets.md#hosted-release-order)
kept operations disabled until the compatible API, both viewers, the
exact-origin Provider restriction and the Admin bundle passed verification.

## December 18 · Missed starts

The [missed-start exception](watch-guide-missed-start.md) applies only
when the original has never claimed that airing. Only an explicit Junes guide decision
can open a backup. The exclusive rules below still cover every other case.

## Sunday, December 13

### Exclusive live windows

**P0 across all games, including pop-outs.** The owner replaced the earlier
replay fallback rule. A locked program owns its entire interval, start
inclusive and end exclusive. [Frontend `7d348c9`](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49167744139)
and Junes API `41960c1` shipped this rule. Firefox showed moving Tekken 8
gameplay after the pre-roll on the verified owner at 21:52 UTC. Junes
confirmed a Strive live → reserved → same-owner live sequence after the
Worker recovery rollout. Viewer outage recovery and slot exit still need
independent verification.

The following rules apply outside an explicit [missed-start decision](watch-guide-missed-start.md#how-junes-decides).
The [Street Fighter 6 corrections](tv-fgc-early-end-handoff.md)
were verified in fresh viewers. Older builds can retain the old end.
The correction reader accepts only an exact authorized timing change.

- Junes supplies an optional `/guide` field `liveWindow` with the
  [weekly program](watch-guide-timeline-handoff.md#exclusive-programming)
  identity and bounds. A future window limits the next transition. During
  the window the guide spans exactly one matching reservation, with no replay
  slots. A fresh `live` selection supplies one verified source. Keep the
  owner's title through commentary and breaks. Recheck at the earlier of
  evidence expiry and the scheduled end. Never infer liveness from a listing.
- A late start, early exit or lost proof leaves the owner on **Reserved**
  standby. Stop stale media even at an unchanged version. Never substitute
  another source, replay, link or countdown. A matching fresh guide can
  restore coverage. A known lock can veto a conflicting guide but cannot
  authorize playback. Without a lock, failed reads still show unavailable.
- At the exclusive end, read the guide again. A clipped replay uses
  `sourceStartsAt ?? startsAt` as its original clock. Validate the returned
  offset against that clock, then advance by monotonic elapsed time. A
  source starting at 18:00 rejoins at 390 seconds at 18:06:30 even when its
  visible segment starts then. Never seek live.

### Deployed traffic controls

See the [December 13 incident record](junes-request-limits-handoff.md#december-13-p0-mitigation-for-600-expected-viewers)
for guide 503s, the paired network check, viewer retry behavior and the
limits of the isolated 600-client rehearsal.

[Azure run 49165388657](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49165388657)
deployed `c070d1c`. At 21:24:54–59 UTC Chrome on BattleLedger completed
10/10 public Junes reads covering one catalogue, eight guides and one weekly
schedule. At 21:24:57.845873 UTC Tekken game `49783` still returned the
previous v2 Wild Winter replay. This verifies paced reads only. The
[later Firefox observation](watch-guide-sunday-pilot.md#record-results)
confirmed Tekken motion after the exclusive ownership release.

### Earlier Sunday evidence

The [deployed viewer](watch-guide-sunday-pilot.md#deployed-viewer-before-staging)
at `fde0779` passed anonymous standby checks before staging. Junes reported
QA API `dbbd500` and Worker `bcdea58` after the [weekly rollout](../../Sengoku-Junes/docs/watch-guide-week.md#qa-rollout-order).
4o4 opened at 4 PM Eastern with game `36963`. Its Fatal Fury bracket
`1773359` had a separate 6 PM start. The TNS Avatar window opened at 7 PM.

The [five-hour timeline](watch-guide-timeline-handoff.md) shipped in
`b15cb78` with guide-only listings. Public weekly listings shipped in
`5e78e59` and matched all 16 staged commitments. Verify expected streams,
Eastern rollover and actual playback separately.

## Connected frontend and QA handback — December 12, 2026

**Frontend `3767261` deployed.** The [main rollout](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49063472543)
kept the application from `0f20cf2`. Junes reports
[QA enforcement](junes-request-limits-handoff.md#qa-rollout) active on API
`3b63bea`. The [continuous QA run](../../Sengoku-Junes/docs/continuous-programming.md)
is armed for [Sunday's pilot](watch-guide-sunday-pilot.md) and the separate
[Monday Strive #235 window](watch-guide-twitch-pilot.md).
Programming approval is separate from any rate limit rollout.

### December 12 pilot baseline

**Local regressions.** On `3767261`, `npm run test:e2e:watch-guide` passed
24 Chrome checks (19 connected and five preview). The connected suite also
passed all 19 checks in Playwright Firefox. Simulated providers covered
interruptions, timed rejoin, hidden windows, pop-out, autoplay and recovery.

**Deployed viewer.** On December 12 at 10:54 PM EST (December 13,
03:54:26–03:54:51 UTC), Chrome 159 loaded [BattleLedger](https://battleledger.io/watch-guide)
with `main-G4MB4SND.js`. The eight QA guides were uncached, game `18` at
version 2 and the others at version 1. There were seven standby rows, one
YouTube replay (`107706`) and no live selections. At 1440px and 390px the
lineup showed all eight rows without page overflow or uncaught errors.
The session was simulated anonymously and external media was blocked.
The YouTube player offered retry and a provider link as expected. This
check established read access and layout only. The narrow view was emulated.

**Edition checks.** The public QA `/api/tv/channels/{gameId}/editions`
reads used December 13 05:00 UTC through December 15 05:00 UTC with
`limit=100`. Each returned one matching dated entry, a confirmed end and
no next page. All times in the table are EST.

| Event | Game | Start.gg parent | Scheduled start | Monitoring end |
| --- | ---: | ---: | --- | --- |
| 4o4 SNK Sundays | 73221 | 983206 | Dec 13, 4 PM | Dec 13, 10 PM |
| Flow State — TNS Avatar Legends #8 | 114292 | 981818 | Dec 13, 7 PM | Dec 13, 11 PM |
| TNS Guilty Gear Strive #235 | 33945 | 982595 | Dec 14, 8 PM | Dec 14, 11:59 PM |

Recheck at staging and each window. A confirmed edition does not prove a
live stream. [Backend's catalogue handoff](../../Sengoku-Backend/docs/catalog-integrity-repair.md#tns-online-intake-and-junes-handoff)
confirms TNS intake. Backend `61f3da2` and local snapshot work at `91f5087`
introduce no new viewer requirement.

**YouTube eligibility confirmed upstream.** The [Junes handoff](../../Sengoku-Junes/docs/watch-guide-replay-handoff.md#first-airing-and-expiry)
and Worker `f9599ae` require explicit `madeForKids=false` for eligible
YouTube items. Unknown and true are excluded. No additional browser field
or provider API credentials are needed. Real playback remains a separate check.

### December 12 deployment results

#### QA preview and API access

[PR #4](https://github.com/KDotIV/Sengoku-FrontEnd/pull/4) deployed
documentation revision `7f3627b` through the [Azure preview workflow](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49062012652).
The production build and 346 unit tests passed locally. CI installed dependencies,
built the site and uploaded it. Azure reported environment `4` ready. The
temporary preview returned HTTP 200. The main and connected guide bundles matched the local
build by SHA-256. Application code and the public release were unchanged.

| Chrome check | Result |
| --- | --- |
| Preview with real public QA reads | Both Junes catalogue and Provider league reads failed CORS. The viewer displayed Retry channels. This preview origin is outside the documented allowlists. |
| BattleLedger comparison | The same main bundle loaded eight channel rows and the public league request returned 200. No CORS or uncaught page errors were observed. |
| Preview at 1440px with an intercepted 429 | Ten reconnect events during a three-second `Retry-After` produced one catalogue retry after 3.01 seconds. |
| Preview at 390px with an intercepted 503 | One catalogue retry after 5.02 seconds recovered to the synthetic standby channel. Both viewport checks passed without horizontal overflow or uncaught errors. |

Session responses were simulated anonymously and provider media was blocked.
Both failure cases used synthetic recovery data. Verify actual rejections
from an approved origin under [controlled conditions](#rate-limit-browser-checks).
Keep PR previews outside both allowlists. The owner chose
[one standing frontend](mvp-priorities.md#single-frontend-and-production-release).
The [workflow](../.github/workflows/azure-static-web-apps-wonderful-rock-033284310.yml)
updates a temporary preview on PR changes and requests cleanup on closure.
[Cleanup succeeded](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49063472637).
Only the default environment remained and the old preview returned 404.

#### Public release

**Request controls.** [Azure deployed `0f20cf2`](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49059524186).
The BattleLedger bundles `main-G4MB4SND.js` and `chunk-CmyoveiL.js` matched the
production build. At 1440px and 390px, Chrome loaded the catalogue and all
eight QA guides without uncaught page errors. The pop-out read only game
`114292` after catalogue validation and returned to the guide. External media
was blocked for these checks. The Azure hostname redirected to BattleLedger,
so this run verified one browser origin.

With **intercepted responses** on the deployed build, a catalogue 429 with a
three-second wait suppressed ten reconnect events and led to one recovery
read. Ten rapid Finder submissions produced one request and a later explicit
search succeeded. These checks exercised browser behavior. The
[deployed server checks](#rate-limit-browser-checks) remain open.

**Earlier playback release.** The [Azure build and deploy job](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49023754495)
succeeded on `main` for [`eb63728`](https://github.com/KDotIV/Sengoku-FrontEnd/commit/eb63728402ebcf5cc336230fbc673dd4139325af),
including the connected guide from `e198a52`. Both public origins returned HTTP 200
and served `main-2ZHWMBKQ.js` and `chunk-BevxSmK9.js`, matching the local production
build. The channel memory and playback recovery messages were present in the deployed code.

| Where | Verified on December 12 |
| --- | --- |
| [BattleLedger](https://battleledger.io/watch-guide) and [Azure default hostname](https://wonderful-rock-033284310.4.azurestaticapps.net/watch-guide) | In fresh Chrome sessions at 1440px and 390px, the catalogue and all eight guides loaded from Junes without credentials. Channel switching, standby, opening and dismissing Schedule, and page width passed. No uncaught page errors were observed. |
| Both hosts, desktop | Home card and navigation targeted the connected guide. The Home card opened it. The standby screen entered and exited fullscreen. |
| BattleLedger, in-app browser | Game 18 played the approved UMvC3 YouTube recording muted. The player advanced from 1:44:20 to 1:44:34, paused, then showed 1:44:47 playing after resume. The selected channel returned to Broadcast Standby automatically. |
| BattleLedger, independent end check | At 20:44:55.999 UTC Junes still reported `replay` at offset 6,295. The first observed `empty` response was at 20:45:01.048 UTC. Version stayed 1. UMvC3 remained selected, with zero players and no upcoming recording. These samples bound the observed change without proving frame-exact cutoff. |

**Scope for Junes and Backend.** This closes the BattleLedger replay and
end-of-slot checks in the [Junes P0 handoff](../../Sengoku-Junes/docs/watch-guide-replay-handoff.md#broadcast-activation-p0).
That UMvC3 slot ended at 20:44:56 UTC. Playback on
the Azure default hostname, a physical phone, sound on selection and provider
fullscreen remain unverified. The [error 5 investigation](#youtube-startup-investigation-december-12)
remains a separate automated-browser issue.

The deployed frontend uses the public **QA** Junes API. The earlier
[Junes rollout record](../../Sengoku-Junes/docs/worker-azure-deployment.md#vip-discovery-rollout)
identifies Worker `f9599ae` and the previous API `45712b0`. The Worker checked
55 recordings across eight games. No slots were published by that deployment.
See the [MVP priorities](mvp-priorities.md) for remaining acceptance work.

### Rehearsal and demo coverage

Junes confirmed the December 12 rehearsal began at 4 PM EST. Anonymous QA
reads at 21:00:35–36 UTC returned `replay` on eight channels, 15 published
slots in total and zero live items. Strive returned version 1 with two slots.
UMvC3 returned version 2 with a new slot. These reads verify publication only.

The [original demo](../../Sengoku-Junes/docs/continuous-programming.md#original-eastern-demo-dates-in-2026)
started on December 13 at 4 PM EST. [Ongoing QA](../../Sengoku-Junes/docs/continuous-programming.md#ongoing-qa)
replaced its December 20 cutoff. Check the actual guide at entry,
transitions and Eastern midnight. Junes owns publication and discovery.
The [Strive pilot](watch-guide-twitch-pilot.md#before-the-window) remains
a separate dated check. Live takeover and timed return still require
actual playback evidence.

### Viewer behavior

- The home card’s **Browse channels** link and main navigation open
  **TV_FGC** at `/watch-guide`. The isolated
  `/watch-guide/preview` remains available by direct URL. No preview schedules,
  IDs or video metadata enter the connected experience.
- Use the [Junes replay contract](../../Sengoku-Junes/docs/watch-guide-replay-handoff.md).
  The anonymous game catalogue is shared with the VIP editor. All enabled
  channels stay visible in returned order. Numbers indicate display position.
  [The viewer service](../src/app/services/watch-guide.service.ts) reads
  `GET /api/tv/channels/{gameId}/guide?missedStart=1&corrections=2` for
  each channel. There is no extra live query. The lineup shows current
  and upcoming programming.
  **Schedule** opens the full upcoming list in local time without tuning away.
  **Back to TV_FGC** closes the schedule.
  A reservation alone cannot authorize playback. Failed reads remove playable media.
- Resizing the viewer changes only its height. The full lineup stays below
  the divider and the page scrolls vertically. On narrow screens the schedule
  scrolls horizontally with pinned game names. Choosing a channel brings the
  viewer back into view.
- Remember the last game ID in local storage only after a provider confirms
  playback. Restore that enabled game if it has programming, including
  reserved standby for its active owner.
  Otherwise prefer an eligible live channel, then a replay, then an available
  channel. Outside exclusive windows, multiple streams have no server
  ranking. The initial selection uses a deterministic provider and session
  ordering. A viewer can change unclaimed streams. A manual channel choice
  survives background refreshes.
- Poll the selected channel, visible rows and open details every 30 seconds,
  with a hard deadline of 60 seconds
  or the next transition measured conservatively from request start. Refresh
  at transitions, reconnect, visibility restoration and player end, subject to
  the [request controls](#frontend-request-controls) below.
  Stop playback in hidden tabs. Respect equal-version withdrawals. A disabled
  channel triggers a catalogue refresh. Read failures back off from 5 to 60 seconds.
- Start muted when the player is ready and more than half visible. Selecting a
  channel or another eligible stream requests sound unless the viewer muted it
  during this visit. Keep the mute choice in memory only. If the browser blocks
  audible playback, retry muted once. If playback is still blocked, offer Play.
  Keep the provider's pause, captions, volume and settings available. The footer
  shows the source, local airtime, sound toggle and Schedule. Show direct links
  only for blocked, failed or undersized players. TV_FGC uses the official
  [Twitch player](https://dev.twitch.tv/docs/embed/video-and-clips/)
  and the [YouTube IFrame API](https://developers.google.com/youtube/iframe_api_reference)
  with [privacy-enhanced embeds](https://support.google.com/youtube/answer/171780).
  Below the actual player minima of 400×300 for Twitch or 200×200 for YouTube,
  offer a direct provider link. No video goes through the development proxy.
- Junes time drives tuning, pause recovery and standby. Estimate the local
  monotonic timestamp of each new server sample at the request midpoint.
  Include elapsed time while the lineup and player load. Junes validates the
  full replay slot and our reader checks its offset. At 14:31:00, a replay
  starting at 14:00:00 should play at 1,860 seconds. On resume, seek to the
  current position. Once the first frame plays, correct a startup delay over
  five seconds if the provider reports a positive position. During continuous
  playback, correct drift over five seconds on two consecutive ten-second
  checks. Preserve pauses during polls. Keep YouTube replays at normal speed
  via its playback rate API. Never seek live streams.
  Native controls, ads, keyframes and browser policy can affect actual timing.
  The owner's automatic rejoin decision supersedes the earlier suggestion to
  preserve manual seeks and show a separate Rejoin schedule button. Leave the
  [provider controls unobscured](https://developers.google.com/youtube/terms/required-minimum-functionality).
- Empty and reserved channels show a test pattern. Outside exclusive
  windows, count down only to a published future recording.
  At the boundary, wait for a valid guide before playing anything.

### Frontend request controls

**Updated December 13 for pilot traffic.** Each window, including the pop-out, keeps its own
request state. [Junes](junes-request-limits-handoff.md#what-junes-measures)
measures all windows on one IP together in local tests. The public GET
contract is unchanged. [Provider limits](backend-request-limits-handoff.md)
are separate.

- Only overlapping public GETs with the same URL and query share a network
  request. The last unsubscribe cancels it. The [helper](../src/app/shared/public-reads.ts)
  discards completed results, errors and cancellations. It never shares session,
  protected or mutation requests. The existing snapshot cache remains separate.
- Refresh the catalogue every two minutes. Try the last played game first.
  Discover initial programming at 400 ms intervals until selected. Then defer
  offscreen channels until visible or requested. First replay selection is
  immediate. During rapid channel changes, the last choice in the next 400 ms
  gets the fresh read. No old replay starts while waiting. Concurrent retries
  share pending work, repeated retry clicks are limited per resource and
  reconnect events settle for 400 ms. Visibility restoration, return from a
  pop-out and program expiry still require a valid clock sample. Hiding or
  leaving cancels queued work. Expiry always removes stale media.
- A Junes HTTP 429 pauses new catalogue, guide and schedule reads in that window. The
  longest outstanding `Retry-After` wins. For a missing, unreadable or invalid
  header, wait 60 seconds. Only rejected and due reads resume automatically.
  A 503 with retry advice delays the affected resource.
  A failed read never becomes an empty channel. The VIP game
  picker uses the same catalogue and retains explicit retry.
- Tournament Finder and Home ignore repeat submissions for 400 ms. Finder
  cancels superseded searches. A search 429 pauses further searches across
  filters using the same delay rules. Search requires a new explicit submission.
  League refresh controls wait independently and honor readable retry delays.
  Manual checks of saved snapshots, feed reloads and VIP game option reloads
  have a 400 ms guard. Account changes and uncertain writes still trigger their
  dedicated recovery reads without replaying a write.
- Synthetic browser tests simulate ten reconnect events, a rejected guide
  read and a change from replay to live during the wait. Unit tests cover
  cancellation, independent games, hidden windows, stale playback and concurrent
  deadlines. These checks send no load to deployed services.

### Rate limit browser checks

For [release sign-off](junes-request-limits-handoff.md#remaining-verification),
use the existing approved frontend origin and real Junes responses during
an authorized check. Exercise deliberate failures in isolation.
Record the frontend and API revisions, effective origin, browser, viewport,
UTC times, status, readable delay and recovery outcome. Keep malformed-header
and other injected cases labeled synthetic. Do not load test QA.

- [ ] **CORS and errors.** Check `https://battleledger.io` and
  `https://wonderful-rock-033284310.4.azurestaticapps.net` independently.
  If the latter redirects, record that gap. Confirm JavaScript sees an
  uncached 429 and can read `Retry-After` via `Access-Control-Expose-Headers`.
  Verify rounding up to the longest applicable wait, continued denial of
  unrelated origins and a readable uncached 503 on counter failure.
- [ ] **Wait and resume.** Check overlapping 429s, the 60-second fallback
  for an unreadable delay, reconnects, rapid tuning and the VIP picker.
  No new guide or catalogue requests should leave the affected window during
  its cooldown. Check the visible guide refreshes after the wait, hidden
  windows stay idle and the pop-out revalidates independently. A 503 follows
  ordinary read backoff. Failed reads cannot start playback. A known
  exclusive window keeps its standby display without claiming live status.
- [ ] **Fresh programming.** On desktop and mobile, require a fresh guide and
  server clock after recovery. Check game and session identity, live takeover,
  the current replay at its returned offset, and removal of withdrawn media
  even when the version stays the same. Distinguish confirmed empty or reserved
  selections from standby held by a known exclusive window during an outage.
  Record [actual Twitch playback](watch-guide-twitch-pilot.md)
  separately during approved coverage without deliberately causing a rejection.

### Pop-out player

**Deployed in [`e3b9976`](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49030224991).**
The live site loaded eight games and returned from the one-channel pop-out
with external media blocked. The Azure default hostname redirected to
BattleLedger. Pop out beside Fullscreen requests a resizable
720×530 window at `/watch-guide/popout/:gameId`. The browser controls window
placement and may open a tab. Keep the player visible. Each window independently
stops playback and requests when hidden and refreshes on return. There is no
audio-only mode. See [YouTube's background player policy](https://developers.google.com/youtube/terms/developer-policies)
and [Twitch embed requirements](https://dev.twitch.tv/docs/embed/).

- On a successful open, the original tab keeps the full lineup and removes
  its player. **Show player** focuses the separate window. To resume playback
  in the original tab, choose **Return to TV_FGC** in the pop-out, close it,
  select **Play here** or choose a channel in the lineup. Leaving TV_FGC closes
  its window. A blocked pop-up leaves the original player intact.
- The compact route checks the anonymous catalogue, preserves the channel
  number and polls only the requested game's guide. It skips account startup.
  With the full guide hidden, this costs one routine read every 30 seconds,
  plus the initial catalogue validation. Transitions, reconnects,
  visibility changes and retries can add reads. Both windows refresh while
  visible. Provider video traffic continues in the visible player.
- Both directions require fresh Junes programming. Keep a preferred broadcast
  only while eligible. Each new embed may buffer and audible playback may
  require Unmute. The mute choice and public broadcast preference are the
  only player settings transferred. No new Junes or Provider endpoint is needed.

**December 12 local checks.** The five pop-out cases passed in Chrome and
Playwright Firefox with simulated SDKs. They cover one player, mute and live
selection, rejoining a replay, a blocked window, closing, visibility changes,
navigation, channel changes and resizing. The anonymous QA read test opened
the compact route with one real channel guide and blocked external media.
Unit tests observed one routine guide read in each of three 30-second cycles
and no requests for 90 seconds hidden.

During the approved Strive rehearsal, installed Firefox 162 launched directly
in headless mode played the compact route muted from 2,502 to 2,508 seconds,
about three seconds behind Junes. With WebDriver BiDi attached, the same
browser reported YouTube error 5 in both the original and pop-out windows.
Real audio continuity while switching tabs and the live Twitch handoff still
need verification in a regular browser. No deployment is implied by these checks.

### Junes handoff for immediate live interruptions

No Provider change is needed. During an [exclusive window](#exclusive-live-windows)
only a matching guide can start the owner's feed. Lost proof leaves the
window reserved until coverage returns or the interval ends.
Scheduled boundaries trigger reads, but an unscheduled live arrival or early
withdrawal can remain unknown until the next 30-second poll plus request time.

If immediate detection between polls is required, Junes should publish an
approved notification mechanism and reconnect behavior. No notification
endpoint is assumed here. A channel change notification should trigger a fresh
anonymous guide read, including at the same version, without supplying playable
media itself. Verify an interruption just after a poll, withdrawal during a
replay, missed changes during disconnect, and a live ending after the original
slot expires. Never restart the interrupted slot or move the later schedule.

### Local verification

The production build uses the public QA HTTPS origin for Junes. Development
uses [proxy.development.cjs](../proxy.development.cjs), retaining the existing
local Provider settings. Only the public channels and numeric guide paths can
reach Junes, via GET. The proxy replaces local headers and strips response cookies.
The regular development server still expects a local Provider for account checks.

| Command | Scope and observations |
| --- | --- |
| `npm run test:unit` | 322 passed, including asynchronous cue completion, slow starts, server time, persistent drift, pause recovery, muted fallback, provider errors, late callbacks, sizing and single-channel polling |
| `npm run test:e2e:watch-guide` | 23 Chrome tests passed with simulated data and SDKs. Coverage includes muted entry, channel changes, blocked autoplay, preference and channel memory, pause, takeover and return, schedule boundaries, standby countdown, fullscreen, mobile layout and pop-out. Set `WATCH_GUIDE_BROWSER=firefox` to use Playwright Firefox. |
| `npm run test:e2e:vip` | Six synthetic tests passed during the initial integration, including assigning a game, conflict recovery, catalogue failure, permission denials and disable |
| `npx tsc -p e2e/tsconfig.json` and `npm run build` | Passed. Component styles include warnings above 2 kB. The enforced 4 kB maximum is unchanged |
| `npm run test:e2e:watch-guide-qa` | Reads current public QA channels and guides through the local HTTPS dev server. Simulates an anonymous Provider session and blocks external media in the roster test. Playback test runs only with an explicit game ID |

### QA playback evidence for Junes

On December 12, the local frontend at `https://localhost:4284` rendered the
eight QA games in Chrome and Edge with 1440px and 390px viewports. Seven were
empty at version 0. UMvC3 (game 18) returned the version 1 replay
**TNS UMvC3 Season 8 Championship - Top 16**. Its single approved window was
19:00:00–20:44:56 UTC. Do not reuse this schedule or hardcode its video ID.

In the earlier manual-player check the official YouTube frame loaded the
selected video. Junes returned 825 seconds at 19:13:45 UTC. The embed fit a 390px
viewport and the selected view entered and exited native fullscreen. Rejoin
schedule refreshed the frame and direct link to 827 seconds at 19:13:47 UTC.
**Playback failed with YouTube error 5** in headless Chrome and Edge. The app
offered Retry player and Open on YouTube. A separate unmodified YouTube iframe
without Angular also stayed at zero with no playable data during the check.
The cause remains unresolved. Requested offsets do not prove observed playback.

The owner subsequently saw the recording play in a mock test. The screenshot
shows 28:52 elapsed, without a simultaneous Junes clock sample. With the new
autoplay changes, Chrome again displayed all eight QA channels at both widths.
The separate opt-in playback check allowed only game 18's current YouTube slot.
Both headless and headed Chrome and headed Edge reported error 5. At
20:03:32 UTC, Edge received version 1 at 3,812 seconds. Ten media responses
returned HTTP 200, but the player failed to advance. Retry player and Open on
YouTube appeared. These checks did not establish the cause or verify real
autoplay, pause recovery or synchronization. Log only aggregate media status
counts. Keep media URLs, headers and browser state out of reports.

#### YouTube startup investigation, December 12

Two independent issues surfaced. The frontend called `playVideo()` immediately
after `cueVideoById()`. The player briefly reported buffering and then settled
on CUED. On the same local HTTPS build, both Chrome and Playwright Firefox
made zero media requests over 41 seconds without a click. The frontend now
waits for CUED before starting a YouTube replay. Live streams still use READY.
The [IFrame API](https://developers.google.com/youtube/iframe_api_reference)
uses separate callbacks for state 5 (cued), error 5 (HTML5 playback failure)
and autoplay denial. The simulated player now finishes its cue asynchronously.

For the browser comparison, a one-off development build on
`http://localhost:4287` used disposable profiles, anonymous public reads
restricted to the catalogue and this game 18 slot, and one official player.
No request interception or manual Play click was needed. Media stayed on
YouTube. The comparison measured provider events and elapsed video time.

| Browser and launch | Result with the cue fix |
| --- | --- |
| Installed Firefox 162, directly launched headless | At 20:20:53–20:21:05 UTC playback advanced from 4,850 to 4,862 seconds. |
| Installed Chrome 159, directly launched in a regular window | At 20:22:14–20:22:26 UTC playback advanced from 4,931 to 4,943 seconds. |
| Installed Chrome 159, headless | Error 5, even outside Playwright. |
| Chrome 159 with Playwright, regular window | Error 5 with both isolated and persistent temporary contexts, even with routing disabled. |
| Playwright Firefox 159, headless | Error 5 both through Playwright and with the same test executable launched directly. [Playwright uses its own patched Firefox build](https://playwright.dev/docs/browsers#firefox). |

Installed Firefox also confirmed muted entry through the official API at
20:29:05 UTC. Pause held at 5,347 seconds through a successful guide refresh
for 10.5 seconds. Resume rejoined at 5,360 seconds, then reached 5,368 at
20:29:29 UTC, about one second behind the schedule. The check used the
player API for pause and resume. Chrome also started muted but showed
variable buffering. One first reading lagged eight seconds, motivating the
initial position correction above. An earlier Chrome check stalled after a
seek. Both final single-browser checks on the updated local build confirmed
muted entry, a 10.5-second pause through a refreshed guide and sustained
playback after automatic rejoin. Times below are UTC, positions in seconds.

| December 12 check | Paused | Refreshed Junes offset | Rejoined | Last observation |
| --- | ---: | --- | --- | --- |
| Installed Firefox | 5,553 | 5,558 at 20:32:38 | 5,567 at 20:32:47 | 5,580 at 20:33:00 |
| Installed Chrome, regular window | 5,612 | 5,617 at 20:33:37 | 5,626 at 20:33:46 | 5,639 at 20:33:59 |

The remaining error is environment-dependent. Neither Playwright routing
nor a retry click is necessary to reproduce it. The exact cause remains
unknown. The opt-in test now measures muted entry without clicking Play,
separates a slow start from an explicit denial and still fails on provider
errors. Playwright Firefox reported error 5 with media readiness at zero
despite ten HTTP 200 POST responses. Its independent catalogue check saw
five of eight guides on the first run, then passed with all eight on desktop
and mobile. A successful guide read alone cannot verify playback.

### Release checks still open

1. **Continuous QA.** Carry the [remaining pilot checks](watch-guide-sunday-pilot.md#follow-through-the-run)
   into eligible windows. Verify fresh guide recovery, Eastern midnight
   rollover, playback on a physical phone and a timed return separately.
2. **Live observation.** Use [both Firefox windows](watch-guide-missed-start.md#next-live-observation)
   before a natural takeover. Preserve the December 14
   [Strive #235 checklist](watch-guide-twitch-pilot.md) as a dated record.
   Do not replay expired events. A live podcast needs separate approval.
3. **Further YouTube checks.** During a future approved replay, check playback
   on the Azure default hostname if served directly, audio preference,
   fullscreen and narrow-screen recovery. The opt-in local QA test uses
   `WATCH_GUIDE_REPLAY_GAME` only for
   an approved current YouTube game. Chrome is the default. Optional
   `WATCH_GUIDE_BROWSER` values include `msedge` and `firefox` with the matching
   Playwright build. Keep the variable unset for the Twitch pilot.

---

## Historical integration assessment — December 6

The December 6 assessment through “Deployment evidence and remaining
activation” preserves the early proposals and API inventory. For current
guide reads, weekly schedules and operator access, use the
[December 27 handoff](#december-27--current-qa-handoff).

## Reviewed baseline and evidence limits

| Checkout | Reviewed revision and working-tree boundary |
| --- | --- |
| Frontend | `3471501`, including the selected-stream, adjustable-split, fullscreen and navigation preview; the subsequent desktop-width review does not change its API boundary |
| Sengoku-Backend | `4002d5725d4c4279e427ee01acc670b095c5fe1b`; VIP contract files unchanged by concurrent local work |
| Sengoku-Junes | `738b7437604ee58348bb95945bd706b2b1cc080e`; public endpoint/DTO source reviewed |

Backend contains unrelated staged/unstaged work. Junes has existing edits in `AGENTS.md`,
`docs/architecture.md`, `docs/vip-admin-handoff.md` and `src/Junes.Infrastructure/TwitchTokenProvider.cs`.
All were preserved. Public-origin/schema-5/QA read evidence is committed in `738b743`.

No live API/provider probes were made. Historical deployment evidence, synthetic checks
and actual playback are different acceptance levels. Recheck revisions/deployment records.

## Approved product behavior and ownership

The [design draft](watch-guide-design-draft.md) has persistent game-channel rows, a dominant
selected stream, adjustable vertical stream/schedule split and stream fullscreen.
This supersedes earlier prose prohibiting a dominant player. Empty channels stay
visible; broadcaster availability does not define the roster.

`/watch-guide/preview` uses fictional programs/hosts/times/numbers; standby is not playback.
`GuideProgram`/`GuideChannel` fixtures are not API DTOs; never send their IDs upstream.

| Owner | Responsibility |
| --- | --- |
| Junes | Enabled game channels, discovery, eligible live results, real broadcast programming, freshness, default-feed policy and publication |
| Backend | Existing account/session/CSRF boundary, Admin VIP proxy and the separate ordinary-user source-request/review workflow |
| Frontend | Viewing layout, selection, official embeds, resizing/fullscreen, responsive accessibility and contract-driven read/recovery behavior |

Fullscreen/resizing need no endpoint; direct Junes public reads need no new Provider proxy.

## Existing public Junes contract

Routes: [ApiHost.cs](../../Sengoku-Junes/src/Junes.Api/ApiHost.cs):38–48. No public cookie/CSRF/gateway credentials.

| Route | Existing response | Limits and meaning |
| --- | --- | --- |
| `GET /api/tv/channels` | Array of `{gameId,name}` | Enabled channels, ordered by name; independent of whether a stream is live |
| `GET /api/tv/channels/{gameId}/editions` | `{items,nextAfter,serverTime}` | Catalog metadata, not a broadcast schedule; unknown/disabled channel returns 404 |
| `GET /api/tv/channels/{gameId}/live` | `{items,serverTime}` | At most 100 stored eligible streams; enabled channel with none returns 200 with `items:[]`; unknown/disabled channel returns 404 |

Edition items: `id`, `sourceEditionId`, nullable `startggTournamentId`, `name`, `startsAt`,
`monitoringEndsAt`, `hasConfirmedEnd`, `isMajor`, nullable `urlSlug`, `observedAt`.
See [CatalogServices.cs](../../Sengoku-Junes/src/Junes.Application/CatalogServices.cs):6–9.
Monitoring ends and tournament dates are not confirmed airtimes.

Edition requests accept UTC `Z` timestamps `from`/`to`, defaulting to now through
30 days ahead. The span is at most 366 days, begins no earlier than seven days ago
and ends no later than 366 days ahead. `limit` is 1–100, default 100. Keep the same
window while following the returned numeric `nextAfter`; do not derive a cursor.
Ordering is source edition ID, not time or broadcast priority. Invalid bounds return
400. See [foundation](../../Sengoku-Junes/docs/backend-foundation.md#current-http-contract) and
[PostgresCatalogStore.cs](../../Sengoku-Junes/src/Junes.Infrastructure/PostgresCatalogStore.cs), lines 12–20.

Live items contain `provider`, `key`, `sessionId`, nullable `broadcasterId`, nullable
`title`, `evidence`, `verifiedAt` and `expiresAt`.
See [BroadcastServices.cs](../../Sengoku-Junes/src/Junes.Application/BroadcastServices.cs), lines 7–9.
For Twitch, `key` is the login, `sessionId` the broadcast and `broadcasterId` the
numeric broadcaster identity. For YouTube, `key`/`sessionId` identify the video;
`broadcasterId` identifies its channel. A YouTube channel ID is not a playable video.

Live/edition responses use `Cache-Control: no-store`; GET never triggers discovery.
Live DTOs lack program ID/kind/description, edition association, schedule, priority,
default, version and truncation indicator. Never infer these from titles/query order.

Observations expire after 180 seconds using database time; failures retain eligible
last-known data only until expiry; assignment/content evidence also constrains eligibility.
Use returned `serverTime`/`expiresAt`, not a new 180-second timer. Empty results cannot
distinguish offline sources, disabled polling, missing approval or expired verification:
say “No eligible live broadcasts.” See [discovery](../../Sengoku-Junes/docs/stream-discovery.md#api-and-administration-boundary)
and [eligibility](../../Sengoku-Junes/docs/content-eligibility.md).

## Immediate live viewing versus a real timed guide

Channel/live reads can support persistent rows and explicit eligible-feed selection
after activation/playback acceptance. Keep empty channels, retain the chosen eligible
feed across refreshes and expose alternatives. The first item is not an endorsed default.

It cannot populate the preview's precise program blocks. Upcoming editions may be
shown separately as tournament metadata, with unknown broadcast times explicit.
VIP weekly windows control discovery cadence and possible game hints; neither they
nor edition durations may be transformed into confirmed broadcast slots.

The [pilot](../../Sengoku-Junes/docs/pilot-channels.md) contains SF6, Tekken 8, Strive, City of
the Wolves, Marvel Tōkon, UMVC3, Avatar Legends and Granblue Rising. The preview replaces
Avatar with Smash Ultimate; this does not authorize a roster migration. Use returned
enabled IDs; Junes should confirm display order/numbering and any intended roster change.

## Junes additions to define and publish

These are semantic proposals, not approved routes/payloads. Junes owns the final
additive contracts, persistence and rollout.

1. **Real programming:** stable program/segment identity, game association, approved
   content kind, title/context, source/feed association and dated UTC time bounds.
   Distinguish expected and actual starts/ends, uncertain ends, delays, cancellations
   and overruns. Support simultaneous feeds without inventing nonoverlapping slots.
2. **Selection:** publish default/ranking semantics, eligible alternatives, stable
   playback identity and the reason a feed is selected. Define what happens when a
   chosen session ends, changes game or loses eligibility; preserve manual selection
   while eligible and avoid mid-match switches caused only by metadata changes.
3. **Windowed reads:** publish bounds, ordering, continuation, completeness/truncation
   and missing-window behavior. Provide coherent program/feed relationships and
   server time so each game row can render actual scheduling information.
4. **Freshness/recovery:** define revision/version semantics, effective provider/game/content
   expiry, stale states, cancellation/removal, retry guidance and conditional reads. Publish an
   interim visible-tab polling policy if real-time notifications are not yet ready.
5. **Notifications, if delivered:** specify hub URL, origin/credential policy, groups,
   message/version contract, snapshot/subscription race handling and reconnect recovery.
   Define invalidation across API replicas and how duplicate/out-of-order events behave.
6. **Content scope:** expose authoritative tournament/podcast context if the UI uses
   those labels. The fixture's Showcase category and replay-like scheduling are not
   approved live contracts; broader content/replays require a separate published scope.

The [architecture](../../Sengoku-Junes/docs/architecture.md#build-a-guide-for-ongoing-and-future-events)
already sketches guide snapshots, ETags, now/next, outbox and SignalR. Those remain
planned, despite `If-None-Match` being allowed by CORS. Publish actual routes/DTOs,
representative responses and contract tests before the frontend consumes them.

Eligibility requires fresh active-set evidence or a source-bound dated approved program,
plus fresh provider/game evidence. VIP enablement is not blanket approval. Program
management remains repository-reviewed configuration, not a browser API.

## Backend administration and ordinary-user requests

Keep the existing Admin-only Provider `GET /api/admin/vip-sources` and
CSRF-protected `PUT /api/admin/vip-sources/{key}`. PUT returns a complete saved
definition and incremented version; create at 0, edit/disable at the returned version.
Disabling sends the full preserved definition with `enabled=false`; no DELETE exists.
On 409 or an uncertain save, read and reconcile before an explicit subsequent write.

Reuse `UserService`, credentialed reads and protected writes; clear protected state on
identity changes and never replay writes automatically. Gateway keys remain server-only.
See [VIP integration](vip-source-admin-integration.md) and [Backend's contract](../../Sengoku-Backend/docs/vip-admin-integration.md).

Ordinary users need the separate [channel data-add request workflow](vip-source-request-handoff.md).
Backend must publish durable submission/status and Admin review contracts, accepted
channel formats, ownership/visibility, duplicate and uncertain-response recovery,
and concurrent decision behavior. A request must not call the Admin PUT, automatically
create/enable a source or establish broadcast eligibility. Neither sibling currently
provides that request/review API. This is separate from public TV_FGC access.

## Deployment evidence and remaining activation

Committed Junes `738b743` supplies public origin
`https://sengoku-junes-api-qa.azurewebsites.net` for an origin-only `junesApiUrl` setting.
No trailing slash or `/api`; the Worker origin is not a substitute. Frontend values
remain empty. Origin configuration/rebuild is future work, not changed by this handoff.

[Junes' handoff](../../Sengoku-Junes/docs/vip-admin-handoff.md#public-channel-endpoints-and-watch-guide)
records successful eight-channel reads and GET-only CORS for `https://battleledger.io`
and `https://wonderful-rock-033284310.4.azurestaticapps.net`, without credentials.
Unapproved origins received no CORS permission; localhost was not added. These probes
do not establish deployed browser playback or cookie behavior.

The [rollout record](../../Sengoku-Junes/docs/worker-azure-deployment.md#schema-5-application-rollout--december-6-2026)
records healthy API/Worker source `873f71d`, schema 005/private DatabaseAssets rc.3.
Polling stays disabled; source/VIP/observation counts are zero. Catalog sync/maintenance
run independently. Old schema-4/API-unavailable notes are historical; health is not playback.

Authenticated Provider registry GET and revoked-session checks passed in the recorded
QA acceptance. Create/read/edit/stale-version/disable, CSRF and ordinary-user denial
still need deployed acceptance; preserve polling-disabled policy during Admin checks.
Owners complete source/program review, remaining credentials, monitoring and explicit
activation, then publish deployed revisions and real evidence.

## Frontend playback, sizing and fullscreen

Use validated identities for one selected official embed; never include credentials.
Avoid remounting for title-only updates. Cancel obsolete reads on channel changes,
preserve last-good metadata on transient failures and remove expired live claims.
Distinguish playback errors from ended feeds; provide explicit retry/alternative actions.

Twitch requires at least **400×300** and the embedding host's `parent` hostname for
its iframe. Include the actual BattleLedger/Azure hostname and fullscreen permission;
test mobile user-gesture behavior. [Official Twitch contract](https://dev.twitch.tv/docs/embed/video-and-clips/), checked December 6, 2026.

YouTube requires at least **200×200**, with room for visible controls. Supply the
host `origin` for IFrame API integration. Handle embedding denial 101/150, missing
Referer/equivalent client identity 153 and `onAutoplayBlocked`; retain a visible
manual-play/fallback path. See the [official IFrame API reference](https://developers.google.com/youtube/iframe_api_reference), checked December 6, 2026.

### Mobile player

On the connected guide, a 402 CSS pixel phone previously left 370 pixels for the
player after margins and borders. The stream now uses the full width through the
760px breakpoint. The lineup keeps its gutters and horizontal schedule scrolling.
Both the guide and pop-out reserve the selected provider's minimum video height
plus room for controls. The actual player box still decides whether an embed fits.
The preview has no provider and keeps its original sizing.

At less than 400 usable pixels wide, Twitch shows **Rotate to watch** and a
direct link. Rotating or widening the window loads the eligible player when it
fits. YouTube can still play in portrait down to its own minimum. Mobile browsers
may require a tap. Keep the official controls visible and offer **Play** when
autoplay is blocked.

If native fullscreen is unavailable, **Expand** fills the browser viewport.
A rejected fullscreen request also uses this layout. **Exit expanded view** or
Escape restores the inline view. Schedule can open above the expanded player.
Resizing within the allowed dimensions keeps the same embed.

For local synthetic checks, run `npm run test:e2e:watch-guide -- --grep mobile`
with Chrome or set `WATCH_GUIDE_BROWSER=webkit` with Playwright WebKit installed.
Both passed with intercepted guide responses and simulated players.

| Touch viewport in CSS pixels | Local acceptance |
| --- | --- |
| 402×874 and 400×640 | One Twitch replay frame survived both resize limits, expansion without native fullscreen, Schedule and return. |
| 390×844 → 844×390 → portrait | Twitch live loaded on rotation. The in-page view handled a rejected fullscreen request. Selecting YouTube after returning to portrait loaded one live player. |
| 375×667 | A tap on Play started the YouTube replay after blocked autoplay at the smallest split. |

Physical iPhone verification remains open. Check moving Twitch and YouTube video,
a tap to start if required, sound, rotation and return from expanded view during
an approved broadcast. Record any pre-roll separately from program playback.

## Acceptance matrix and handback

| Check | Required evidence / owner |
| --- | --- |
| Persistent roster | Junes enabled IDs retained with empty live lists; no fixture IDs or unauthorized Smash substitution / Frontend + Junes |
| Eligible live playback | Reviewed real source → provider verification → game/content eligibility → public live read → selected official embed / Junes + Frontend |
| Unknown/stale/offline | Empty, expiry, provider outage and reclassification do not create false live/offline claims; channels remain / both |
| Real schedule | Dated segments, missing airtime, overlaps, delays, overrun/cancellation and timezone/DST render truthfully / Junes contract + Frontend |
| Selection/refresh | Stable eligible selection; explicit alternatives; older responses/notifications cannot replace newer state / both |
| Public origin | Both deployed frontend origins, denied origin, no credentials, documented local test strategy / deployment owners |
| Resizing/mobile | Actual embed minima at splitter extremes, 390px fallback, zoom/orientation, internal guide scrolling and keyboard/pointer controls / Frontend |
| Fullscreen | Real provider playback, enter/exit/Escape/external exit, rejection and media aspect ratio / Frontend |
| Player failures | Autoplay blocked, unavailable/private/embedding-denied video and missing client identity are recoverable and honest / Frontend |
| Admin writes | Persisted full PUT, 409/uncertain-save reconciliation, disable, session/CSRF/role denials and audit evidence / Backend + Junes |
| User requests | Durable submission, own-status visibility, Admin review/concurrency and no implicit registry activation / Backend + Frontend |

Junes/Backend should return additive contracts, examples, test evidence and deployed
revisions/activation limits. Frontend replaces only supported fixture behaviors and
records synthetic versus actual browser/provider acceptance separately. Documenting
these dependencies does not authorize or perform service/configuration/deployment changes.
