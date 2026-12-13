# Watch Guide pilot · Sunday, December 13, 2026

**December 13 — early viewer checks passed.** Staging and on-air checks remain open.
Use [BattleLedger Watch Guide](https://battleledger.io/watch-guide) with
the [Junes continuous QA schedule](../../Sengoku-Junes/docs/continuous-programming.md#eastern-dates-in-2026).
Times below are Eastern Standard Time. Record observations in UTC.
The owner and Junes operator control monitoring, programming and emergency stops.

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
  the person making the stop decision and the [Junes stop plan](../../Sengoku-Junes/docs/continuous-programming.md#controls-and-acceptance).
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
- [ ] **Junes and Backend, 3 PM.** Junes checks the dated stream roster
  and stages the first two recordings per channel. Recheck each edition's
  parent, game, start and confirmed end across all pages using `nextAfter`.
  Refer missing or conflicting records to Backend without repeating intake.
- [x] **Frontend, after staging.** At 20:08 UTC [the public viewer](watch-guide-timeline-handoff.md#qa-browser-evidence--december-13-2026)
  matched both recordings for every game, version 3 for game 18 and
  version 2 elsewhere. All eight standby clocks pointed to 21:00 UTC.
  Desktop and emulated mobile showed the same details and no early player.

## On-air checks

Repeat at both candidate starts. Use ordinary viewing traffic only.

- [ ] **Establish the starting point.** Tune to the game before the expected
  start. Capture the current kind, slot, offset and next transition. Verify
  the lineup and Schedule at 1440px and 390px. Identify emulation separately
  from a physical phone. Record any redirect from the Azure hostname.
- [ ] **Match the broadcast.** Junes confirms the registered feed, fresh
  provider evidence and eligible game. Under the December 13 live-priority
  change, a qualifying single-game feed can carry commentary and breaks
  without a current set. Confirm the Junes rollout before claiming that path.
  Compare anonymous
  `/api/tv/channels/{gameId}/live` and `/api/tv/channels/{gameId}/guide`
  reads in sequence. Match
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

Use **passed**, **failed** or **unobserved** for each check. Keep missing
coverage open. Record public IDs, timestamps and outcomes only. Exclude
tokens, raw payloads, private source data and media URLs.

| Game | Entry on desktop and mobile | Transition | Midnight revision |
| --- | --- | --- | --- |
| Avatar Legends `114292` | Pending | Pending | Pending |
| Fatal Fury `73221` | Pending | Pending | Pending |
| Granblue `48548` | Pending | Pending | Pending |
| Strive `33945` | Pending | Pending | Pending |
| Marvel Tōkon `107706` | Pending | Pending | Pending |
| Street Fighter 6 `43868` | Pending | Pending | Pending |
| Tekken 8 `49783` | Pending | Pending | Pending |
| UMvC3 `18` | Pending | Pending | Pending |

Record desktop and phone results separately in each cell. Include UTC times.

| Evidence | 4o4 SNK Sundays | TNS Avatar #8 |
| --- | --- | --- |
| Origin, build, browser, device and viewport | Pending | Pending |
| Game, parent, provider, broadcaster and session | Pending | Pending |
| Live and guide server times, guide version and kind | Pending | Pending |
| First motion, sound, mute, fullscreen and mobile fallback | Pending | Pending |
| Pop-out, background, return and single-player check | Pending | Pending |
| Replay interruption and live expiry or withdrawal | Pending | Pending |
| Returned program, expected offset and observed position | Pending | Pending |
| Outcome, unresolved issues and responsible owner | Pending | Pending |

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
- [ ] Carry unobserved live coverage, overlap or return checks into the next
  eligible window. Recheck the [Strive roster](watch-guide-twitch-pilot.md#before-the-window)
  on Monday. Sunday's results cannot establish that broadcast.
- [ ] At midnight starting December 20 EST, Junes stops new live claims and
  replay starts. Verify final standby on each channel after its last recording
  finishes. Leave programming and shutdown actions to the operator.
