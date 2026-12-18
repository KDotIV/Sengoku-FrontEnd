# TV_FGC missed starts

The [Junes handoff](../../Sengoku-Junes/docs/watch-guide-missed-start.md)
defines a single exception to [exclusive live windows](watch-guide-integration-handoff.md#exclusive-live-windows).
It applies to the main viewer and pop-out on every enabled game.

Junes can open a backup only if the scheduled broadcast has never claimed
the slot. It waits at least five minutes and requires two fresh, complete
negative checks. Only Junes can make this decision. A countdown, a failed
read, a player error or a weekly schedule change cannot trigger it.

Both views replace the usual anonymous guide request with
`GET /api/tv/channels/{gameId}/guide?missedStart=1`. Keep the existing
request pace, visibility rules, cooldowns and evidence deadlines. No extra
lookup is needed. The original `liveWindow` and weekly listing retain the
event name, identifiers and start-inclusive, end-exclusive bounds.

| Guide decision | What the viewer can play |
| --- | --- |
| No exception | The verified scheduled owner or reserved standby during its window. |
| Revision 1 | A single authorized replay fragment or standby. Tune from `sourceStartsAt` using the Junes clock and offset. |
| Revision 2 | The first verified alternate live feed on this game or standby. Keep its provider, key, account and session pinned through breaks. |
| Revision 3 | The original owner or standby for the rest of the window. A renewed Twitch session must retain the original provider, key and account. |

Revisions may skip ahead at the same guide version. Match `missedStart.airingId`
to the original window and retain the same `since`. Both views label the
actual backup and keep the scheduled event visible in Schedule. Loss of live
proof stops the player. No other source can take over a pinned backup except
the verified original. A fresh guide is required after the window ends.

Session storage and messages between paired windows can reject stale
decisions. Neither can grant playback. A pending local read batched with
the other window's read may confirm the same decision once. A lower
revision, conflicting source or missing decision cannot undo a known claim.

## Release checks

1. Junes confirmed the database grants and API `d01be64`, including legacy
   and opt-in reads for all eight games. Older viewers keep the original
   owner or standby.
2. Run `npm run test:unit`, `npm run test:e2e:watch-guide`,
   `npx tsc -p e2e/tsconfig.json` and `npm run build`. Check the deployed
   main viewer and pop-out with intercepted services and simulated media.
   Confirm one muted player, timed replay, backup pinning, loss of proof,
   original reclaim, reload and pop-out return.
3. Send the frontend revision and verification results to Junes before
   Worker activation. Confirm roster health and coordinate any live checks.
   Record actual provider playback separately from synthetic transitions.
   Neither a successful build nor a passing fixture proves a live takeover.
