# TV_FGC five-hour timeline — Frontend to Junes

**December 27, 2026 review.** The [weekly read](../../Sengoku-Junes/docs/watch-guide-week.md#anonymous-read)
supplies seven Eastern dates on the public build. [Continuous QA](../../Sengoku-Junes/docs/continuous-programming.md#ongoing-qa)
replaced the pilot cutoff. The demo measurements below used API
`dbbd500` and Worker `bcdea58` on December 13. See the
[release map](current-integration-context.md#december-27-release-map) for later deployments.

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
Live evidence expiry determines when to recheck a stream. The end of a
reservation can be known before the actual live feed ends.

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
  Protect every locked live interval, including when coverage is unavailable.

## Exclusive programming

The scheduled live program owns its interval on every channel. Clip
recordings at the edges. The weekly grid and Schedule retain the original
listing throughout a [missed start](watch-guide-missed-start.md#what-both-viewers-read).
The [current channel and player](../src/app/components/watch-guide/channel-listing.ts)
show the actual media selected by the fresh guide. A row can say
**Reserved · Backup live** or **Reserved · Backup replay** while the player
shows the backup title. A reservation alone never starts media.

Match `guide.liveWindow` to the weekly program by `airingId`, `programId`
and exact UTC bounds. A draft can change. A locked owner retains the same
title and interval across midnight unless the [guide correction chain](tv-fgc-delayed-brackets.md#schedule-corrections-in-open-viewers)
explicitly changes the bounds. Apply each whole operator version per game
before checking overlaps. A stale week, missing field or stored owner
cannot release a lock or provide playable media.

Show **Expected live** in advance, **Live now** on confirmation of the
original and **Reserved** on standby. At the end read the guide again
and honor the original `sourceStartsAt` of a clipped recording.
See [playback acceptance](watch-guide-integration-handoff.md#exclusive-live-windows).

## Requested order

Junes owns [weekly planning priorities](../../Sengoku-Junes/docs/watch-guide-week.md#weekly-planning-priorities).
The viewer never ranks programs. The [024 admission rule](../../Sengoku-Junes/docs/tournament-inventory.md#bracket-admission)
applies to new live polling and reservations. Evaluate eight entrants
per bracket or a qualifying prior edition of the series for that game.
Tournament-wide counts serve a separate purpose in major classification.

1. Rank eligible live events by in-person major, in-person US, online
   across regions, then other qualifying registered coverage. A recognized
   major or more than 500 unique tournament entrants qualifies for the
   first tier when held in person. Existing live locks stay protected.
2. Prefer unseen admitted recordings, then least recently aired repeats.
   Break ties by recent US in-person, recent US online, then other eligible
   recordings. Recent priority ends 168 hours after tournament completion.
   A start exactly 168 hours after the first actual Junes airing is allowed.
   Later starts are barred. Honor one-pass restrictions.
3. Keep unfilled time visible. A live-only registration cannot supply an
   archive. A VIP listing on its own cannot authorize a takeover.

Junes lists [VIP live priority](../../Sengoku-Junes/docs/tournament-inventory.md#vip-live-priority)
as pending. The December 27 proposal for lower-priority live sources
is a local draft for 025. Neither gives the viewer a new selection rule.

## Frontend release boundary

The [service](../src/app/services/watch-guide.service.ts) reads
`WATCH_WEEK_ENABLED` from the build environment. The owner requested the
demo rollout after the populated QA check. Junes confirmed capacity for
a monitored check at 19:37 UTC. This does not establish venue capacity.
Only a fresh guide can start a player or a standby countdown.

To return to guide-only listings, set `watchWeekEnabled` to `false` in
[the public environment](../src/environments/environment-api.prod.ts)
and redeploy. Verify one catalogue, eight guides and zero schedule requests
on a fresh visit. The development build already uses this setting.

When enabled, `GET /api/tv/channels/{gameId}/schedule` supplies one snapshot
per listed game. The [queue](../src/app/components/watch-guide/channel-week.state.ts)
spaces starts at least a second apart for the selected channel, open details
and visible rows. Tab and time changes reuse a valid snapshot. Expire it at
`nextRefreshAt` and read again when due and visible.
Stop weekly work while hidden. The pop-out only needs the guide.
Use the shared cooldown on 429, bounded backoff and readable retry advice on
503, and a catalogue refresh on 404. Failed reads show unavailable. Never
merge withdrawn or stale records into a new revision.

The [reader](../src/app/services/watch-week-contract.ts) checks the seven
Eastern intervals, lock states, coverage, gaps and crossing identities.
Deduplicate each `airingId` before splitting the display. Use the coverage
and gaps from Junes. Selecting a segment or gap tunes that channel to its
current broadcast, even while browsing a future day. The labeled Schedule
buttons in the lineup and player open details without changing channels.
The pinned channel and player follow the fresh guide even when its version
is unchanged. The [exclusive rule](#exclusive-programming) supersedes the
earlier fallback behavior in the examples below.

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

**Populated opt-in, 19:33:55–19:34:01 UTC.** All 17 reads succeeded.
Revision 2 supplied 398 distinct replays across eight channels. All 112
channel, day and viewport comparisons passed. Each of 48 midnight crossings
appeared once in the relevant window at both widths. The six draft days
had two short gaps on December 19, four seconds for Fatal Fury and three
for UMvC3. With all eight guides empty the player stayed on standby.
There were no media requests. This was a separate browser session from
the deployed guide-only `b15cb78` check at 18:52 UTC.

**Public weekly release.** [Azure run 49154729277](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49154729277)
deployed `5e78e59`. At 19:42:49–55 UTC Chrome matched the release bundles
and 400 forecast replays. The eight schedule reads started 400–417 ms apart.
Each of 112 initial windows and 16 overnight comparisons passed at 1440px
and emulated 390px. Browsing and opening details kept the total at 17
anonymous Junes reads, all successful.

**After staging, 20:08:23–31 UTC.** The same viewer matched all 16 committed
recordings against 391 forecast airings. Each channel counted down to
21:00 UTC without media. Five later Sunday forecast gaps affected Strive,
Granblue and Tekken. These were projections beyond both commitments.
Neither check included a planned live program. The later
[December 20 viewer check](tv-fgc-delayed-brackets.md#viewer-release-receipt-december-20-utc)
showed the reserved Tekken program in both windows. The
[SF6 observation](watch-guide-missed-start.md#december-19--street-fighter-6)
verified moving backup footage in both windows after joining.

## Local and remaining acceptance

- Local December 13 checks passed the production build, 66 TV_FGC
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
- Verify revised drafts, owner continuity across Eastern midnight and
  protected standby after proof expires. Check a late start with an
  explicit backup separately from an owner returning after a break.
- Only the [current guide selection](../../Sengoku-Junes/docs/watch-guide-replay-handoff.md#selection-and-playback-identity)
  can switch playback to live. After the protected interval ends, follow the fresh guide
  and its replay offset, including zero, or show standby as directed.
