# Watch Guide five-hour timeline — Frontend to Junes

December 13, 2026 · Junes acknowledged the [rolling week MVP task](../../Sengoku-Junes/docs/watch-guide-week.md).
The [weekly read](../../Sengoku-Junes/docs/watch-guide-week.md#anonymous-read)
is deployed to Junes QA at `dbbd500`. An isolated browser verified it
with the frontend candidate. Public frontend weekly reads remain off.

## What the public guide supports

The [public guide](../../Sengoku-Junes/docs/watch-guide-replay-handoff.md#public-guide-read)
at `GET /api/tv/channels/{gameId}/guide` already supplies the channel clock,
published replay slots, reservations and current selection. The timeline can
show five hours in local time using those reads. A reservation protects time
without promising a stream. An empty selection can still have future slots.

The [QA rotation](../../Sengoku-Junes/docs/continuous-programming.md#how-recordings-enter-and-leave-rotation)
commits up to two whole recordings at a time. Short recordings can leave part
of the window unpublished. The frontend cannot predict the next recording.
Tournament dates and monitoring windows do not establish broadcast times.
Live evidence expiry determines when to recheck a stream. Its end is unknown.

## Seven-day acceptance

- Prepare the first draft seven Eastern calendar days ahead. On Sunday the
  seven public tabs span Sunday through Saturday. The next Sunday is in preparation.
- At midnight in `America/New_York`, lock today's complete plan and roll
  the visible week forward. Keep the next six days **Expected · subject to
  change** as polling revises the forecast. Retain explicit gaps, cancellations,
  emergency withdrawals and the current playback offset across midnight.
- The frontend uses Eastern dates for the week, including 23- and 25-hour
  days, and shows the five-hour window in the viewer's local time. Device
  midnight cannot move a tab or lock a day. The public guide alone cannot
  establish whether a day is complete, locked or a draft.
- Return the planned times, program identity, game, title, coverage and
  independent schedule revision without disclosing private evidence.
  A planned stream can overlap the replay that plays if no live session qualifies.

## Requested order

Junes ranks eligible YouTube and Twitch broadcasts for each game. The viewer
must never infer priority from a name or a tournament date.

1. In-person streams for recognized majors such as Combo Breaker, Frosty
   Faustings and EVO, or events with more than 500 unique entrants across
   the entire tournament.
2. In-person US streams.
3. Online streams, US and international at equal priority.
4. In-person US tournament recordings from the past seven days.
5. Online US tournament recordings from the past seven days.

The owner clarified these rules with Junes on December 13. The recording
window is 168 elapsed hours from tournament completion. Junes separately
enforces its first-airing limit. See [classification and eligibility](../../Sengoku-Junes/docs/watch-guide-week.md#weekly-planning-priorities).
Existing QA rotation does not establish the new ranking or lock rules.

## Frontend release boundary

The [service](../src/app/services/watch-guide.service.ts) keeps
`WATCH_WEEK_ENABLED` false. The public app uses the usual catalogue and
guide reads only. No preview, test data or weekly fallback can start a player.
The QA release passed the initial schedule and browser checks below.
Confirm shared traffic capacity and obtain rollout approval before
enabling the token in a public build. Keep the local proxy
allowlist unchanged until the endpoint is available and approved there.

When enabled, `GET /api/tv/channels/{gameId}/schedule` supplies one snapshot
per listed game. The [queue](../src/app/components/watch-guide/channel-week.state.ts)
staggers reads and prioritizes the selected channel. Tab and time changes reuse
that snapshot. Refresh at `nextRefreshAt` and after visibility returns.
Stop weekly work while hidden. The pop-out only needs the guide.
Use the shared cooldown on 429, bounded backoff and readable retry advice on
503, and a catalogue refresh on 404. Failed reads show unavailable. Never
merge withdrawn or stale records into a new revision.

The [reader](../src/app/services/watch-week-contract.ts) checks the seven
Eastern intervals, lock states, coverage, gaps and crossing identities.
Render each `airingId` once. Keep expected live windows above the underlying
fallback and exclude them from replay coverage. Each block opens details
without retuning. A fresh guide controls the actual player independently.

## QA browser evidence — December 13, 2026

**Public viewer, 18:35:02–05 UTC.** Chrome 159 served the matching
`fde0779` bundles at BattleLedger. The catalogue and eight guide reads
returned 200, all guides were empty and no weekly reads occurred.
Street Fighter 6 showed standby and an empty Schedule at both widths.

**Isolated opt-in, 18:36:24–29 UTC.** Chrome used a local build
(`main-VML2ISBA.js`) in one ephemeral session at the BattleLedger
origin. Real anonymous requests went to the deployed Junes QA API.
The catalogue, eight guides and eight staggered schedules returned 200.
The browser observed the exact allowed origin, exposed retry advice and
uncached guides and schedules. No extra reads occurred while navigating
or opening program details. No 429, 5xx or page errors occurred.

All eight schedules were revision 1. Sunday the 13th was locked, and
Monday through Saturday were drafts. The initial five-hour view for
each day matched the response on each channel at 1440×960 and 390×844
(112 comparisons). Both widths kept all rows in page flow. The mobile
width was emulated. The only program was **Double Perfect 2026 SF6**,
game `43868`, December 13 from 18:26:02.725702 to 21:23:36.725702 UTC.
It opened in details while the empty guide kept the viewer on standby.
There was no countdown, playing marker, player or media request. All
six drafts and the other seven games had no listings in this sample.

Future checks include a revision change, Eastern midnight, a populated
draft with planned live coverage and the released frontend. Keep the
weekly forecast separate from the current guide's playback commitments.

## Local and remaining acceptance

- Local December 13 checks passed the production build, 66 Watch Guide
  unit tests, 27 Chrome browser tests and 22 connected Firefox tests.
  Simulated data covered the date tabs, proportional slot widths,
  interrupted replays, reservations, empty days, pinned channel names
  and browsing without extra reads or player changes. Los Angeles and
  Tokyo switched to the next day together at Eastern midnight. This is
  separate from the deployed [Sunday pilot](watch-guide-sunday-pilot.md).
- With the [Junes sample](../../Sengoku-Junes/docs/watch-guide-week.example.json)
  enabled only in a local test build, Chrome showed both 1 AM offsets on
  November 1 and distinguished the expected 1:30 AM EDT to 1:30 AM EST
  stream, underlying replay and reservation. Three synthetic channels made
  one schedule read each. An intercepted 503 affected only that row.
  Changing days made no new requests. Standby mounted no player.
- Verify short consecutive recordings, a program spanning a window edge,
  an unpublished gap and a withdrawal at an unchanged version. A failed
  guide read must remain distinguishable from an empty schedule.
- A future listing can overlap a replay without changing playback. Moving or
  cancelling the listing updates the timeline on the next successful read.
- Only the [current guide selection](../../Sengoku-Junes/docs/watch-guide-replay-handoff.md#selection-and-playback-identity)
  can switch playback to live. After coverage ends, follow the fresh guide
  and its replay offset, including zero, or show standby as directed.
