# Watch Guide pilot · Sunday, December 13, 2026

**Status on December 12 — ready for preflight.** Live acceptance is open.
Use [BattleLedger Watch Guide](https://battleledger.io/watch-guide) with
the [Junes continuous QA schedule](../../Sengoku-Junes/docs/continuous-programming.md#eastern-dates-in-2026).
Times below are Eastern Standard Time. Record observations in UTC.
The owner and Junes operator control monitoring, programming and emergency stops.

## Sunday schedule

| EST | UTC | What to check |
| --- | --- | --- |
| 3 PM | Dec 13, 20:00 | Check the eight guides before staging. Verify the published slots and roster after Junes stages them. |
| 4 PM | Dec 13, 21:00 | Continuous programming starts. Tune to Fatal Fury for 4o4 SNK Sundays, game `73221`, Start.gg parent `983206`. |
| 7 PM | Dec 14, 00:00 | Tune to Avatar Legends for Flow State #8, game `114292`, parent `981818`. |
| Midnight into Monday | Dec 14, 05:00 | Compare all eight channels across the first Eastern date change. Follow the fresh guide without restarting the schedule. |

The two tournament starts are opportunities to observe live coverage.
A listed tournament, future slot or private discovery cannot establish liveness.
If nothing qualifies, verify the returned replay or standby and leave the
live check **unobserved**. Keep [Monday's Strive #235 checks](watch-guide-twitch-pilot.md)
separate, including its specific Twitch identity and 7:30–11:59 PM EST window.

## Preflight

- [ ] **Owner and operations, before 3 PM.** Reconfirm monitoring coverage,
  the person making the stop decision and the [Junes stop plan](../../Sengoku-Junes/docs/continuous-programming.md#controls-and-acceptance).
  Backend and Junes should review [shared database capacity](junes-request-limits-handoff.md#sunday-database-readiness),
  the four-connection API pool, new connection failures, guide latency and
  5xx responses, alert coverage and both hosts' readiness. Escalate recurring
  failures before proceeding.
- [ ] **Frontend, before staging.** Record the effective origin, deployed
  bundle and browser. Compare the catalogue and eight successful anonymous
  guides with the [December 12 baseline](watch-guide-integration-handoff.md#december-12-pilot-baseline).
  Expect game `18` at version 2, the other seven at version 1, and no early
  live items. Report discrepancies to Junes. Do not require the previous
  night's replay selections to persist.
- [ ] **Junes and Backend, 3 PM.** Junes checks the dated stream roster
  and stages the first two recordings per channel. Recheck each edition's
  parent, game, start and confirmed end across all pages using `nextAfter`.
  Refer missing or conflicting records to Backend without repeating intake.
- [ ] **Frontend, after staging.** Compare each published guide with the
  operator's readback. Check the game, version, program order, local times,
  `serverTime` and `nextTransitionAt`. The current guide can contain fewer
  than two recordings. Escalate unexpected gaps. Future listings must not
  start early. Confirm the test pattern and countdown where applicable.

## On-air checks

Repeat at both candidate starts. Use ordinary viewing traffic only.

- [ ] **Establish the starting point.** Tune to the game before the expected
  start. Capture the current kind, slot, offset and next transition. Verify
  the lineup and Schedule at 1440px and 390px. Identify emulation separately
  from a physical phone. Record any redirect from the Azure hostname.
- [ ] **Match the broadcast.** Junes confirms the registered feed, fresh
  provider evidence and a matching active streamed set. Compare anonymous
  `/api/tv/channels/{gameId}/live` and `/api/tv/channels/{gameId}/guide`
  reads in sequence. Match
  provider, key, session, game, broadcaster and `startgg-active-set` evidence.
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
