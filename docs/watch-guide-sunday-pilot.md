# TV_FGC pilot · Sunday, December 13, 2026

**The December 13 staging check and desktop playback of Tekken and TNS
Avatar passed.** The 4 PM opening encountered throttling and guide failures.
See the [recorded observations](#record-results) for the exact coverage.

This checklist records the original [BattleLedger TV_FGC](https://battleledger.io/watch-guide)
pilot. Schedule times are Eastern Standard Time. Observations use UTC.
The owner and team now monitor [continuous QA on all eight channels](../../Sengoku-Junes/docs/continuous-programming.md#ongoing-qa)
until stopped. See [follow-up checks](#follow-through-the-run) for the
current rules. Do not repeat the dated staging steps.

## Sunday schedule

| EST | UTC | What to check |
| --- | --- | --- |
| 3 PM | Dec 13, 20:00 | Check the eight guides before staging. Verify the published slots and roster after Junes stages them. |
| 4 PM | Dec 13, 21:00 | Check the initial programming on all eight channels. 4o4 SNK Sundays parent `983206` opens with game `36963`. |
| 6 PM | Dec 13, 23:00 | Tune to Fatal Fury for 4o4 SNK Sundays, game `73221`, bracket `1773359` in parent `983206`. |
| 7 PM | Dec 14, 00:00 | Tune to Avatar Legends for Flow State #8, game `114292`, parent `981818`. |
| Midnight into Monday | Dec 14, 05:00 | Compare all eight channels across the first Eastern date change. Follow the fresh guide without restarting the schedule. |

The two tournament starts are opportunities to observe live coverage.
A listed tournament, future slot or private discovery cannot establish liveness.
If nothing qualifies, verify the returned replay or standby and leave the
live check **unobserved**. Keep [Monday's Strive #235 checks](watch-guide-twitch-pilot.md)
separate, including its specific Twitch identity and 7:30–11:59 PM EST window.

## Deployed viewer before staging

On December 13, [Azure run 49064786307](https://github.com/KDotIV/Sengoku-FrontEnd/actions/runs/49064786307)
was the successful deployment for `main` at `fde0779`. The Azure hostname
redirected to `https://battleledger.io/watch-guide` with HTTP 301. This checks
one effective origin. Both `main-G4MB4SND.js` and `chunk-CmyoveiL.js` served
by BattleLedger matched the local build by SHA-256.

| UTC, December 13 | Anonymous browser | Result |
| --- | --- | --- |
| 16:00:11 | Chrome 159, Home card | Connected guide opened. All eight rows showed standby. |
| 16:01:18 | Chrome 159, navigation | All eight selections passed at 1440×960 and 390×844 after rendering. |
| 16:02:27 | Playwright Firefox 159, navigation | All eight selections passed at both widths. |
| 16:03:30 | Chrome 159, touch emulation | All eight selections and Schedule taps passed at 390×844. No physical phone was tested. |

Each visit made one catalogue read and eight guide reads against Junes QA.
All 36 returned 200 without cookies or authorization and allowed the BattleLedger
origin. The guides returned `no-store` and all nine routes exposed `Retry-After`.
Game `18` was v2 and the other seven games below were v1. Every guide returned
`empty`, with zero recordings, reservations and live items, and no transition
or offset. No media requests, guide errors, 429s or uncaught page errors occurred.
Provider returned the expected signed-out session 401. A separate Provider read
was cancelled during navigation in one Chrome visit. Both later visits completed
the league reads with 200.

At maximum viewer size, all eight rows remained in page flow. On narrow screens
the channel labels stayed pinned through 223px of schedule scrolling. Fatal Fury
and Avatar showed empty schedules. Opening and closing Schedule, entering and
leaving standby fullscreen, and returning Home passed. No countdown or player
appeared without programming.

**Local simulation, 16:06 UTC.** All 19 connected Chrome tests passed on
`fde0779` with intercepted guide and player responses. These covered 429
recovery, autoplay, pop-out, hiding, live interruption, expiry and timed rejoin.
See also the [December 12 tests](watch-guide-integration-handoff.md#december-12-pilot-baseline).
Actual provider playback and transitions still require on-air evidence.

## Preflight

- [ ] **Owner and operations, before 3 PM.** Reconfirm monitoring coverage,
  the person making the stop decision and the [Junes stop plan](../../Sengoku-Junes/docs/continuous-programming.md#stop-and-rollback).
  Backend and Junes should review [shared database capacity](junes-request-limits-handoff.md#sunday-database-readiness),
  the four-connection API pool, new connection failures, guide latency and
  5xx responses, alert coverage and both hosts' readiness. Escalate recurring
  failures before proceeding.
- [x] **Frontend, before staging.** Record the effective origin, deployed
  bundle and browser. Compare the catalogue and eight successful anonymous
  guides with the [December 12 baseline](watch-guide-integration-handoff.md#december-12-pilot-baseline).
  Expect game `18` at version 2, the other seven at version 1, and no early
  live items. Report discrepancies to Junes. Do not require the previous
  night's replay selections to persist.
- [x] **Junes, 3 PM.** At 20:00:42–51 UTC all 16 opening slots were
  contiguous in pairs. The 20:06 weekly check matched all 16 by identity,
  title and timing. The guides had no active selection before 21:00.
- [ ] **Catalogue reconciliation.** Recheck each edition's parent, game,
  start and confirmed end across all pages using `nextAfter`. Refer missing
  or conflicting records to Backend without repeating intake. A complete
  guide alone cannot verify the entire source catalogue.
- [x] **Frontend, after staging.** At 20:08 UTC [the public viewer](watch-guide-timeline-handoff.md#qa-browser-evidence--december-13-2026)
  matched both recordings for every game, version 3 for game 18 and
  version 2 elsewhere. All eight standby clocks pointed to 21:00 UTC.
  Desktop and emulated mobile showed the same details and no early player.

## On-air checks

These were the checks for the two candidate starts. Unchecked items lack
complete evidence across both events. Use ordinary viewing traffic only.

- [ ] **Establish the starting point.** Tune to the game before the expected
  start. Capture the current kind, slot, offset and next transition. Verify
  the lineup and Schedule at 1440px and 390px. Identify emulation separately
  from a physical phone. Record any redirect from the Azure hostname.
- [ ] **Match the broadcast.** Junes confirms the registered feed, fresh
  provider evidence and eligible game. Under the December 13 live-priority
  change, a qualifying single-game feed can carry commentary and breaks
  without a current set. For the original pilot Junes compared anonymous
  `/api/tv/channels/{gameId}/live` and `/api/tv/channels/{gameId}/guide`
  responses separately from viewer checks. Match
  provider, key, session, game, broadcaster and returned evidence. Record
  `curated` and `startgg-active-set` separately.
  Require `verifiedAt ≤ serverTime < expiresAt` on each response. Recheck
  if the session changes between samples. The viewer selects from `/guide` alone.
- [ ] **Watch the switch.** On the selected game, confirm the replay stops
  and one official player shows moving video for the correct event. Record
  time from the first qualifying guide to motion. An unscheduled change can
  take a 30-second poll plus request time to appear. A viewer tuned to another
  game should stay there.
- [ ] **Exercise the player.** Check muted startup, sound on deliberate
  selection, explicit mute across changes, blocked autoplay recovery if
  encountered, resize and fullscreen entry and exit. In portrait, verify
  the direct provider link below the actual player minimum (Twitch 400×300,
  YouTube 200×200). Check playback again with enough space.
- [ ] **Check pop-out and return.** Confirm a single player, correct channel
  and sound preference. Hide each window independently. Hidden windows should
  stop playback and polling. On return, require a fresh guide before playback.
- [ ] **Check expiry and rejoin.** Record takeover and timed return separately.
  Verify the outgoing player disappears on expiry or withdrawal, including
  at an unchanged version. Stop stale playback at the earlier of
  `nextTransitionAt` and 60 seconds from the guide request. Compare the
  current replay position with Junes'
  returned offset plus elapsed time, even if the slot changed. Never seek live.
  If the new selection is `empty` or `reserved`, expect standby. A failed
  read should show recovery and remove unavailable media.

## Record results

**4 PM opening.** At 20:59:36 UTC the browser received HTTP 429 on the
first weekly read after nine successful reads. It exposed an 18-second
`Retry-After`. Junes recorded nine 429s through 21:00:34 and three separate
guide 503s at 21:02:31. A fresh visit at 21:02:45 passed 17/17 reads.
[Recovery in the original session](junes-request-limits-handoff.md#opening-baseline)
remains unobserved. These opening errors preceded the later
[capacity baseline](audience-monitoring-azure.md#baseline).

**Channel evidence.** Times through 23:59 are December 13 UTC, then
December 14 UTC. The eight-channel staging pass above covered every row.
No physical phone results or complete per-game browser comparisons at
the first Eastern midnight (05:00 UTC) are recorded here.

| Game | Observed coverage | Transition or gap |
| --- | --- | --- |
| Avatar Legends `114292` | Desktop live at 00:01:30–00:02:12. | Same player through guide refresh. Slot end unobserved. |
| Fatal Fury `73221` | Junes confirmed protected standby at 23:00:21. | No assigned game at 23:15. First playback unobserved. |
| Granblue `48548` | Countdown before opening. | On-air motion and return unobserved. |
| Strive `33945` | Junes saw live at 22:00:10, standby at 22:02:05, live at 22:02:39. | Same owner and guide v2 with no replay slots. API evidence only. |
| Marvel Tōkon `107706` | Countdown before opening. | On-air motion and return unobserved. |
| Street Fighter 6 `43868` | [Fresh viewers](tv-fgc-early-end-handoff.md#street-fighter-6-evidence) saw a reservation, then the ICFC replay selection after two scoped corrections. | YouTube motion unconfirmed. The owner independently confirmed live Sunday Streets #57. |
| Tekken 8 `49783` | Firefox reached gameplay after the Twitch ad at 21:52. Chrome offered Play. | THE MOVE MONTHLY had exclusive coverage through 23:00. Junes then reported VIPERS with no intervening VOD. The browser handoff was unobserved. |
| UMvC3 `18` | Countdown before opening. | On-air motion and return unobserved. |

See the Junes [exclusive ownership checks](../../Sengoku-Junes/docs/worker-azure-deployment.md#exclusive-live-ownership-and-restart-recovery)
and [shared bracket checks](../../Sengoku-Junes/docs/worker-azure-deployment.md#shared-brackets-and-live-only-series).
Keep UTC timestamps, public IDs and outcomes separate by source and device.
Exclude tokens, raw payloads, private source data and media URLs.

| Evidence | 4o4 SNK Sundays | TNS Avatar #8 |
| --- | --- | --- |
| Origin, build, browser, device and viewport | Junes QA checks only. | BattleLedger `06e2141`, Firefox 159 desktop, 1440 × 860. |
| Game, parent, provider, broadcaster and session | `73221`, `983206`, Twitch `4o4esports`. No confirmed Fatal Fury session in the sample. | `114292`, `981818`, Twitch `tampaneversleeps`, `32645411`, session `321660570460`. |
| Live and guide server times, guide version and kind | At 23:00:21, guide v2 reserved for 23:00–03:00, airing `710b8da5`. | Dec 14 UTC. Junes saw protected standby at 00:00:01. Browser guides v2 live at 00:01:30.959 and 00:02:01.073. Weekly revision 10. |
| First motion, sound, mute, fullscreen and mobile fallback | Unobserved. | Muted autoplay, moving commentary and upcoming matchup. All 22 motion samples advanced. First live frame, audible sound, fullscreen and mobile unobserved. |
| Pop-out, background, return and single-player check | Unobserved. | One Twitch iframe retained across refresh. Other window checks unobserved. |
| Replay interruption and live expiry or withdrawal | No VOD slots on standby. Expiry unobserved. | Zero VOD slots on both reads. No rival, replay or player replacement during the visit. Expiry unobserved. |
| Returned program, expected offset and observed position | Unobserved. | Unobserved. |
| Outcome and remaining work | Junes confirmed protection. First playback remains unobserved. | Opening sample passed. Frontend and Junes still need transition evidence. |

The TNS browser visit made four successful TV reads. Junes still saw the
same live session at 01:00:15 UTC. The [API baseline](audience-monitoring-azure.md#baseline)
covers all channels. These samples establish neither an audience count
nor uninterrupted playback for all four hours.

Report catalogue discrepancies to Backend, missing or stale guide evidence
to Junes, and a correct guide with a failed or incorrect player to Frontend.
For a natural 429, 500 or 503, record the route, UTC time, status, readable
retry delay and next successful selection. Respect the 429 cooldown. For a
503, let the viewer back off and fetch a fresh guide. Keep deliberate
[rejection tests](watch-guide-integration-handoff.md#rate-limit-browser-checks)
outside the pilot.

## Follow through the run

- [ ] Confirm a newly discovered recording actually reaches a public slot
  and plays. Ask Junes to correlate its identity with discovery evidence.
- [ ] Carry unobserved live coverage, pop-out, physical phone and timed
  return checks into an eligible window. Keep the
  [December 14 Strive pilot](watch-guide-twitch-pilot.md#before-the-window)
  separate. Sunday's results cannot establish that broadcast.
- [x] **December 20 cutoff superseded.** Junes verified
  [ongoing mode on December 19](../../Sengoku-Junes/docs/worker-azure-deployment.md#continuous-worker-verification-on-december-19).
  Roster revision 18 appeared at the December 20 Eastern midnight.
  The [05:12 UTC viewer check](tv-fgc-delayed-brackets.md#viewer-release-receipt-december-20-utc)
  confirmed a new Tekken reservation on both surfaces. Leave any future
  shutdown to the operator.
- [ ] At a coordinated [Eastern rollover](../../Sengoku-Junes/docs/continuous-programming.md#rollover-and-recovery),
  compare all eight fresh guides and weeks across midnight. Confirm the
  new locked date and six drafts. Verify any crossing owner's identity,
  offsets for replays and actual playback after fresh evidence.
- [ ] For [missed starts](watch-guide-missed-start.md#next-live-observation)
  use the current `/guide?missedStart=1&corrections=2` selection on both
  surfaces. Record a live backup and the original reclaiming the same
  airing in two already-open windows. A normal start or a new airing
  cannot complete the check. No schedule edits are needed.
