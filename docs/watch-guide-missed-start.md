# TV_FGC missed starts

The [Junes handoff](../../Sengoku-Junes/docs/watch-guide-missed-start.md)
defines a single exception to [exclusive live windows](watch-guide-integration-handoff.md#exclusive-live-windows).
It applies to the main viewer and pop-out on every enabled game.

**The outstanding check is one continuous Firefox observation in both
windows.** The owner saw a moving live backup on SF6 after joining.
Junes recorded a live backup followed by the original on a separate
Tekken airing. See [the next observation](#next-live-observation).

## How Junes decides

Junes can open a backup only if the scheduled broadcast has never claimed
the slot. A countdown, a failed read, a player error or a weekly schedule
change cannot trigger it.

- **Automatic fallback.** Require two distinct fresh complete checks covering
  every pinned original endpoint, both under 180 seconds old and the second
  at or after minute five. A confirmed offline feed can qualify. For a
  [delayed bracket](../../Sengoku-Junes/docs/watch-guide-missed-start.md#delayed-brackets),
  the same different game must be confirmed on consecutive checks of
  the exact registered Twitch account and session. A conflicting set,
  ambiguous category or incomplete check blocks that conclusion. YouTube
  needs its own evidence. Never apply a Twitch category to a simulcast.
- **Admin review.** Ambiguous coverage stays reserved unless an authorized
  Admin confirms the delay with a reason after the same grace period.
  [Mark delayed](tv-fgc-delayed-brackets.md#admin-workflow-through-provider)
  leaves the times and original polling intact. Junes chooses an eligible
  same-game live backup, a timed replay or standby. A verified original
  always takes priority. Hosted verification covered signed-in status only.
- **New brackets.** Under [Junes 024](../../Sengoku-Junes/docs/tournament-inventory.md#bracket-admission),
  new polling and reservations require eight entrants in the individual
  bracket or proven qualifying history for that series and game. Existing
  claims, backup protection and reclaim rules continue. The
  [Backend bracket catalogue](../../Sengoku-Backend/docs/junes-bracket-catalog.md)
  supplies event context. Only a fresh Junes guide can authorize media.

## What both viewers read

The December 18 release used `GET /api/tv/channels/{gameId}/guide?missedStart=1`.
Since the [December 20 viewer release](tv-fgc-delayed-brackets.md#viewer-release-receipt-december-20-utc),
both deployed viewers append `&corrections=2` to this same request for
[schedule adjustments](tv-fgc-delayed-brackets.md#schedule-corrections-in-open-viewers).
Operator versions are independent of both guide versions and missed-start
revisions. A timing change cannot reset the selected source. Keep the existing
request pace, visibility rules, cooldowns and evidence deadlines. No extra
lookup is needed. A missed start preserves the original `liveWindow` and
weekly listing, including the title, identifiers and start-inclusive,
end-exclusive bounds. Apply a separately confirmed correction as one
complete version per game. Retain the chain through its greatest end.
An operator halt stops all playback. Resume only from a fresh guide.

| Guide decision | What the viewer can play |
| --- | --- |
| No exception | The verified scheduled owner or reserved standby during its window. |
| Revision 1 | A single authorized replay fragment or standby. Tune from `sourceStartsAt` using the Junes clock and offset. |
| Revision 2 | The first verified alternate live feed on this game or standby. Keep its provider, key, account and session pinned through breaks. |
| Revision 3 | The original owner or standby for the rest of the window. A renewed Twitch session must retain the original provider, key and account. |

Revisions may skip ahead at the same guide version. Match `missedStart.airingId`
to the original window and retain the same `since`. Both views label the
actual backup. The main viewer keeps the scheduled event in Schedule. Loss of live
proof stops the player. No other source can take over a pinned backup except
the verified original. A fresh guide is required after the window ends.

Session storage and messages between paired windows can reject stale
decisions. Neither can grant playback. A pending local read batched with
the other window's read may confirm the same decision once. A lower
revision, conflicting source or missing decision cannot undo a known claim.

## Release checks

1. Junes confirmed the December 18 grants and API `d01be64`, including
   legacy and opt-in reads for all eight games. On December 20 API
   `8b9fe4c` returned explicit correction arrays for all eight. Clients
   without the missed-start opt-in keep the original owner or standby.
2. Run `npm run test:unit`, `npm run test:e2e:watch-guide`,
   `npx tsc -p e2e/tsconfig.json` and `npm run build`. Check the deployed
   main viewer and pop-out with intercepted services and simulated media.
   Confirm one muted player, timed replay, backup pinning, loss of proof,
   original reclaim, reload and pop-out return.
3. Share the frontend revision and verification results with Junes.
   Confirm roster health and coordinate any live checks.
   Record actual provider playback separately from synthetic transitions.
   Neither a successful build nor a passing fixture proves a live takeover.

## Verification record

Frontend [`1fa5467`](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/50391502675)
deployed December 18, 2026. The main viewer and pop-out passed the
simulated transitions on the published bundles. Installed Firefox showed
advancing backup **recordings** in the pop-out for Strive on YouTube
(5,326 seconds into the source) and Tōkon on Twitch (about 3,553 seconds).
The automated Strive visits in Chrome and Playwright
Firefox returned YouTube error 5. See [Junes’ QA evidence](../../Sengoku-Junes/docs/watch-guide-missed-start.md#qa-evidence).

**Junes confirmed a real live backup and original reclaim on the server.**
On December 19 at 17:03:44–17:04:06 UTC, Junes reviewed the stored decision
for Tekken 8, Fight Night #25 (game `49783`, airing
`d53b6385-80c9-9577-5e24-5e7729f4e002`). The exception opened December 18
at 22:36:24.720304 UTC. Revision 2 pinned Twitch `ciojely`, session
`321660392286`. The original reclaimed with YouTube `REDRTeaotRY` at
revision 3. The record does not date the two individual switches.

**No browser observation was recorded for Fight Night.** The December 18
22:30–22:42 UTC observation window elapsed before the frontend session
resumed. The two-window rehearsal used simulated responses. There is no
browser evidence for that live slot.

On December 19 at 16:59:38–46 UTC one anonymous catalogue read and eight
staggered opt-in guide reads all returned HTTP 200. None selected
`backup-live` or `original` under the missed-start exception. Granblue
(`48548`, version 46, airing `0b4095f6`) returned revision 1
`backup-replay`. Tekken (`49783`, version 53, airing `7c5b43f0`) was
ordinary live coverage of DEFEAT.EXE #1 with zero replay slots. These
API samples describe that interval only. Public guides do not identify
unselected alternatives or establish provider playback.

### December 19 · Battle in SouthTown Year 4 Stage 5

**Both viewers showed standby and then a backup recording. Live takeover
and reclaim remain unverified in the browser.** The slot belonged to
Tekken 8 (`49783`), airing `4328d2e4-7383-4868-9e95-91cc0cd56cc3`,
program `3d219d30-4572-1393-483e-bbf5163630b6`, 19:00–21:00 UTC.
Junes identified the scheduled Twitch account as `kuroraiden` (`59197816`).

| Time on December 19, 2026 (UTC) | Observation |
| --- | --- |
| 19:02:15 | The public guide returned version 54, reserved, no live source and no replay. |
| 19:03:01–19:05:04 | Two isolated Firefox 159 sessions on BattleLedger (`main-JJGQ4BXG.js`) showed reserved standby with no player. The main timeline preserved the one original listing in weekly revision 121. |
| 19:05:23.629582 | Junes opened revision 1. The main viewer saw it at 19:05:31.856 and the pop-out at 19:05:34.399, both still on guide version 54. |
| 19:05:32–19:05:53 | Each displayed “Backup replay · YouTube” for 4o4 Tekken 8 #127 (`ZBwdJjYnZIo`), with one muted embed. The main timeline kept Battle in SouthTown. Both offered Play. |
| 19:05:53.760 | The main player reported YouTube error 5. Both sessions closed by 19:05:54.095 under the agreed stop rule. No second attempt was made. |

All 17 TV reads succeeded. The preflight guide came first, then three
catalogue reads, twelve viewer guides and one weekly schedule. Neither viewer received
revision 2 or 3 during this check. The error was observed only in the
main viewer. Playback progress was unconfirmed in both. This sample
does not establish why YouTube failed or what happened later in the slot.

### December 19 · Street Fighter 6

The [main viewer](https://battleledger.io/watch-guide) and
[direct SF6 pop-out](https://battleledger.io/watch-guide/popout/43868)
share game `43868`. The protected listing was Go For Broke December 2027,
20:00–21:00 UTC on December 19, 2026, airing
`d83897ec-d841-cee7-c6cc-6136e6a15fec`, program
`a140bc6f-b8f5-0905-e826-95a035775794`.

| UTC | Evidence |
| --- | --- |
| 20:04:21.149411 | Frontend's one public opt-in guide returned version 58, reserved with zero slots, no replay and no live source. |
| 20:05:25.325 | Junes still had no live selection. |
| 20:06:05.443 | Junes opened the exception after the qualifying negative poll at 20:06:03.722. |
| 20:06:14.582 | Junes confirmed version 58, revision 2, one live Twitch backup, distinct from the original. |
| 20:07:00.656112 | Junes' public guide still selected `backup-live` for The Gauntlet #3 on Twitch `chris_tatarian`, session `318127362679`. The original listing was unchanged, with one live source, zero replay slots and no replay or offset. |
| 20:07:00.656–20:59:51.040 | All 25 Junes public guide samples returned version 58, revision 2, the same live Twitch session and zero replay slots. No replay or offset appeared in any sample. |
| 21:00:10.238955 | Junes confirmed the slot closed without an original claim. The 21:00 program change was a new airing. There was no reclaim to verify in either window. |

**Live backup playback passed in both Firefox windows.** The owner
clarified that both the main viewer and direct pop-out already showed
moving gameplay when they joined. This supersedes the earlier report
of a visible transition. Junes confirmed the server change from standby
to backup. The actual browser switch was not witnessed.
The main viewer screenshot showed
channel 06, Street Fighter 6, The Gauntlet #3, “Backup live · Twitch”
and an SF6 match frame. The Pop out control identifies the main viewer.
The screenshot corroborates the main display. The owner's report
establishes motion and the second window. No automated viewer opened.

### December 19 · Avatar Legends

For Spudsport Kumite - Dec 2026 on channel 01 (game `114292`, airing
prefix `442a82fe`, 21:30–23:01 UTC), the owner confirmed **Reserved /
Broadcast Standby** on both the main viewer and direct pop-out at the
opening in regular Firefox. Junes reported the slot unclaimed at
21:31:31 and 21:35:35 UTC with no live selection or missed-start
decision. At about 21:38 UTC the owner reported both windows still on
standby. The manual check ended there. Reaching minute five alone does
not authorize a backup.

### December 19 · Clash Under The Sun 15

The owner confirmed standby at opening and again around 22:06 UTC in
both Firefox windows for Street Fighter 6, channel 06 (`43868`, airing
prefix `a3aa7fb8`, 22:00–23:00 UTC). This is a different slot from
Go For Broke. Junes observed a separate same-game live candidate at
22:00:06 and 22:04:05 UTC. The 22:05:21 check did not establish absence.
At 22:06:19 UTC Junes reported live original feeds for both this game
and Avatar without a confirmed game assignment. Neither had an original
claim or a backup decision. No browser transition was observed.

### December 19 · Twitch category rollout

Azure confirmed [Junes Worker `6ebc9d3`](https://github.com/KDotIV/Sengoku-Junes/commit/6ebc9d391a039d335966507ab700c9c30bcc067b)
at 22:17:49 UTC. Junes reported both hosts ready and all 21 existing
live windows preserved. The table reflects Junes' guide samples and
the 22:20:47 UTC check of initial claims. The public `curated` label
alone cannot establish [category confirmation](../../Sengoku-Junes/docs/content-eligibility.md#registered-twitch-category).

| UTC | Channel and airing | Junes result |
| --- | --- | --- |
| 22:20:28 | 06 · Street Fighter 6 · `43868` · `a3aa7fb8` | Clash Under The Sun 15 remained reserved with no replay. |
| 22:20:32 | 07 · Tekken 8 · `49783` · `6c9a2ad4` | NYC Tekken Monthly #80 claimed via Twitch category. Both guide variants returned one live source, no competing recording and matched the weekly listing. |
| 22:20:37 | 01 · Avatar Legends · `114292` · `442a82fe` | Spudsport Kumite claimed via Twitch category. Both guide variants returned one live source, no competing recording and matched the weekly listing. |

At 22:23:06–16 UTC SF6 remained reserved. At 22:24:09 UTC Junes confirmed
that its registered feed was online with a different or unmapped Twitch
category. It could neither confirm SF6 nor count as offline. Tekken and
Avatar remained live with their original owners. Neither airing had a
live backup to reclaim from. No new Firefox observation was made. Frontend
`1fa5467` passed 84 local tests for guide validation, state, ownership
and timeline display using synthetic inputs.

Separately, Devil May Strive #14 (`33945`, airing prefix `d64e05e9`)
had a revision 1 backup replay at 22:20:27 UTC. The original was
live at revision 3 at 22:23:05 UTC with active-set evidence and no
replay slots. These samples establish an original reclaim. No revision 2
live backup or browser transition was observed on that airing.

### December 20 · Later decisions and the Eastern date change

Times below are UTC. The December 19 Eastern programming
day ended at 05:00 UTC. Airing prefixes distinguish successive reservations
even if their titles match.

| UTC | Channel and airing | Result |
| --- | --- | --- |
| 00:02–00:44 | Strive `33945` · `8f2086d2` | Junes saw standby at 00:02:18, live backup by 00:08:13 and the same backup at 00:44:45. No reclaim observed. |
| 00:29–00:44 | Tōkon `107706` · `26db4dfe` | Revision 1 at 00:29 and 00:36, original live at revision 3 by 00:44:45. No intervening live backup observed. |
| 01:04–01:07 | Strive `33945` · `486cc32d` | Standby at 01:04, revision 2 live backup at 01:07:09. |
| 03:04–03:40 | SF6 `43868` · `0376f303` | Other-game evidence pending at 03:04:20, accepted at 03:05:31.531. The guide showed revision 2 at 03:05:48.563. The post-slot record confirmed the backup held from 03:05:32.535 through 03:40 with no original claim. |
| 03:40–04:00 | SF6 · `4d7945d5` | ParagOnline Street Fighter 6 #53 opened on standby and its own original was live by 03:44:06. The owner confirmed automatic playback. This was a new airing. |
| 04:00–05:00 | Tekken 8 `49783` · `adbc3d0c` | Fireball #95 initially had a negative on only one of two pinned endpoints. The second complete negative at 04:06:20.727 opened revision 1 at 04:06:21.979. No live backup or original claimed before the end. |
| 05:12 | Tekken 8 · `30fb72ea` | Both deployed viewers showed standby on the next Fireball #95 airing, guide v58 with an explicit empty correction array. The five successful anonymous reads verified the [new viewer contract](tv-fgc-delayed-brackets.md#viewer-release-receipt-december-20-utc). |

The [Backend handoff](../../Sengoku-Backend/docs/current-context.md) records
Junes QA Worker `8597f75` and schema 024 on December 21. Confirm actual
polling and current assignments with Junes for any later check. A restored
snapshot cannot reproduce private claims or live provider evidence.

### Next live observation

Keep the browser transition and same-airing reclaim open. The earlier
Go For Broke slot confirms backup playback on both surfaces. The separate
Fight Night #25 decision confirms a server-side reclaim on another
airing. Neither provides a complete playback sequence.

For a new candidate, have Junes confirm the original accounts, a distinct
eligible live source for the same game, and a bounded observation window.
Use two independent anonymous windows for the main guide and direct pop-out.
Keep both visible, muted and on the same channel.

#### Regular Firefox check

- Use the installed desktop Firefox in two visible windows with the
  official players. Keep personal tabs untouched. Use separate windows
  for `/watch-guide` and `/watch-guide/popout/<gameId>`. The Pop out
  button on the main viewer intentionally stops its own player.
- Ask Junes to confirm the distinct same-game candidate and the original's
  absence evidence, including any confirmed different game. An unassigned
  game alone cannot establish absence. Use scheduled checks for a manual
  observation. Avoid extra sessions, duplicate reads or real Admin changes.
- Give the owner the channel, direct links, Eastern start and end, and
  earliest backup time. Wait for Junes to clear the observation before
  opening either viewer. Verify the original title and **Reserved** once the slot
  begins. Record a replay in between separately. Skip a claimed original
  or an already selected backup for a full transition test.
- If a backup recording is playing, open the direct pop-out first. Once
  playback starts, a main window in the same fresh browsing session can
  use the saved game. Standby alone does not save a channel. Check that
  both windows show the correct game and remain muted. Keep the lineup
  below the fold during observation to limit background reads.
- Confirm the shared budget before each check. The December 19 bounded
  check allowed normal 30-second guide refreshes, at most 20 combined TV
  reads per rolling minute and a maximum of nine minutes. Stop both on
  the first error or throttle. Avoid reloads, request interception,
  player overrides and retries. Correlate visible playback with Junes'
  decision times.
- Record ads and deliberate Play separately. Use successive visible
  tournament frames to confirm motion. A loaded player, a label, an
  advancing ad or a successful guide read cannot establish playback.

| Observation | Required evidence from each viewer |
| --- | --- |
| Before takeover | The scheduled owner and interval, plus the actual standby or replay state before the live switch. |
| Backup takes over | A fresh revision 2 `backup-live` decision, verified alternate account and session, the backup title, and advancing non-ad video. |
| Original reclaims | A subsequent revision 3 `original` decision on the same airing with unchanged `since`, matching original account and advancing non-ad video before the end. |

Record UTC, the guide version and each provider identity at the transitions.
Check that the original title and times stay on the main timeline, with
one player per session and zero replay slots under either live decision.
A late join, a revision 3 standby, a new airing or a normal original start
cannot establish the complete sequence.
