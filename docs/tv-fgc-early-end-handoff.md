# TV_FGC handoff for an exceptional early end

**December 20 update.** Both deployed viewers now reconcile
[versioned corrections](tv-fgc-delayed-brackets.md#schedule-corrections-in-open-viewers).
The December 13 decision below allowed two exceptional changes with fresh
sessions. The current Admin workflow protects active broadcasts. A direct
trim requires a future unclaimed window. A confirmed active original may
only extend its end through a reviewed plan.

## Street Fighter 6 evidence

- **Junes** applied the authorized World Warrior US/Canada East Final
  correction for game `43868` at 00:43:09 UTC on December 14. Airing
  `096c2f9e-6007-f7c2-b306-a9e581a254a2`, program
  `1435d5e0-0a7f-d9a7-b94a-aa0472352df5` began at 22:00 UTC on December 13.
  The original end of 07:59 UTC on December 14 moved to 00:30 UTC that
  day (7:30 PM Eastern on December 13). At 00:43:40 UTC Junes observed
  guide v3 and weekly revision 15 with ICFC #5 as the timed replay.
- **Frontend** made one fresh anonymous Firefox 159 visit to BattleLedger
  at 00:46:32–50 UTC, with only game `43868` preselected. All three TV
  reads succeeded. Locked weekly revision 16 preserved the corrected end
  and showed Smash the Galaxy #207 (`9f317cc8-c3f7-b45d-59e9-0336db1f280e`)
  from 00:30 to 06:00 UTC. Guide v3 at 00:46:33.627469 UTC was `reserved`.
  The viewer and row agreed across four samples. No iframe or media played.
- **Second correction** Junes ended only the unclaimed Smash the Galaxy
  reservation at 00:55:35 UTC. A fresh Firefox visit at 00:57:01–23 UTC
  showed revision 17 and guide v3 selecting ICFC #5. The offset was
  3,568 seconds from the original 23:57:34 UTC source start. All three TV
  reads succeeded. YouTube rendered zero frames before the iframe
  disappeared. The actual seek and playback remain unverified.
- **Verified live takeover** Sunday Streets #57 took the slot from
  01:00:00.567886 to 04:59 UTC. At 01:01:46–53 UTC Chrome showed guide
  v3 and weekly revision 18 with only that owner, one Twitch frame and
  no replay. The check stopped on an uncaught JavaScript exception before
  motion. Its source is unknown. Junes confirmed the same session at
  01:03:17 UTC and relayed the owner's independent confirmation of live
  footage. Recovery in an already-open viewer or pop-out remains unverified.

## Why open viewers need special handling

At frontend `06e2141`, [LiveWindowLocks](../src/app/components/watch-guide/live-window-locks.ts)
keeps the first owner in memory and per-game session storage, including
across reloads. A shorter interval conflicts with that lock. A replay or
missing owner can leave the viewer on reserved standby until the original
end. The main page can learn a lock from today's schedule or the guide.
The pop-out checks its own guide. A weekly revision alone cannot release
either window. Already loaded code needs a client update to handle corrections.

## Current verification

- [x] **Junes** implemented [ordered corrections](../../Sengoku-Junes/docs/operator-controls.md#frontend-playback).
  Each link matches the original game, airing, program and precise bounds.
  Keep the chain until the latest end reached by that airing.
- [x] **Frontend** reconciles each complete operator version from a fresh
  `/guide?missedStart=1&corrections=2` and rejects stale or contradictory
  releases. A weekly entry cannot select a player. Preserve the original
  source clock for a clipped replay. See the [two open viewers](tv-fgc-delayed-brackets.md#connected-two-viewer-check)
  and [published viewer checks](tv-fgc-delayed-brackets.md#viewer-release-receipt-december-20-utc).
- [ ] **Joint regression** keep local coverage for sessions opened before
  and after the correction, reload, hidden resume, stale same-version reads,
  wrong airing, failed reads and unaffected neighboring channels. Verify
  the timeline, details and single player agree. Record the UTC cutover,
  revisions, guide kind and observed player result separately for synthetic
  tests and any approved deployed check.
