# TV_FGC Twitch pilot — TNS Guilty Gear Strive #235

**Historical checklist for December 14, 2026.** The dated #235 window
has closed. The preflight below established registration only. No paired
browser and provider result for this particular airing is recorded here.
Do not repeat these dated steps. For ongoing QA, use the
[Junes rollover plan](../../Sengoku-Junes/docs/continuous-programming.md#ongoing-qa)
and the [next eligible observation](watch-guide-missed-start.md#next-live-observation).

The [Sunday results](watch-guide-sunday-pilot.md#record-results) cover
December 13. The [December 12 catalogue read](watch-guide-integration-handoff.md#december-12-pilot-baseline)
confirmed the separate Strive edition and monitoring end.

**Observe normal viewing only.** Keep [rate limit testing](watch-guide-integration-handoff.md#rate-limit-browser-checks)
separate from this pilot. Do not induce rejections or change enforcement.
If a 429 or 503 occurs, record UTC time, effective origin, route, status,
readable retry delay and the next successful guide selection. Respect the
cooldown. A failed read cannot establish that live coverage ended.

| Check | Expected value |
| --- | --- |
| Monitoring window | Monday, December 14, 2026, 7:30 PM to 11:59 PM EST. Start inclusive, end exclusive. In UTC this is December 15, 00:30 to 04:59. |
| [Dated Start.gg tournament](https://www.start.gg/tournament/tns-guilty-gear-strive-235/details) | Parent `982595`, main bracket `1772102`, redemption `1772103`. The tournament starts at 8 PM EST. There is no guaranteed airtime. |
| Channel and feed | Junes game `33945`, Twitch login [tampaneversleeps](https://www.twitch.tv/tampaneversleeps), broadcaster ID `32645411`. The Twitch session ID identifies the actual broadcast. |
| Junes deployment | [Worker `f9599ae`](../../Sengoku-Junes/docs/worker-azure-deployment.md#vip-discovery-rollout) and [QA API `3b63bea`](junes-request-limits-handoff.md). Recheck the dated roster and effective request mode before the window. |

## Before the window

**Before the rehearsal.** On December 12 at 20:48:56 UTC the [bounded Strive
editions read](https://sengoku-junes-api-qa.azurewebsites.net/api/tv/channels/33945/editions?from=2026-12-14T00%3A00%3A00Z&to=2026-12-16T00%3A00%3A00Z&limit=100)
returned one match for `982595`, no next page, start 01:00 UTC and confirmed
monitoring end 04:59 UTC on December 15. At 20:48:57 UTC the
[live read](https://sengoku-junes-api-qa.azurewebsites.net/api/tv/channels/33945/live)
had zero items. The [guide](https://sengoku-junes-api-qa.azurewebsites.net/api/tv/channels/33945/guide)
was `empty`, version 0, with no live items, replay slots or reservations.

**Possible overlap.** A replay can be in progress when the pilot begins.
At 7:30 PM EST on December 14,
read the current Strive guide again. Record the kind, version, server time,
current slot and next transition before checking for live coverage. The
December 12 samples cannot establish Monday's lineup.

- [ ] **Junes operator** follows the [current runbook](../../Sengoku-Junes/docs/continuous-programming.md#controls-and-acceptance).
  Recheck coverage, approval, host readiness, provider connectivity, active
  revision, actual database state and source scope. Recheck the edition across
  all pages using `nextAfter`. Route missing, duplicate or conflicting records
  to [Backend](../../Sengoku-Backend/docs/catalog-integrity-repair.md#tns-online-intake-and-junes-handoff).
  Do not repeat intake.
- [ ] **Operator and owner** verify the exact #235 feed, game, provider and
  window against the dated roster and Start.gg. Escalate any mismatch or
  loss of monitoring coverage. No substitute feed, VIP workaround, manual
  replay or automatic extension.
- [ ] **Frontend** records the running build, browser, viewport and UTC time.
  Open [BattleLedger](https://battleledger.io/watch-guide) and the
  [Azure hostname](https://wonderful-rock-033284310.4.azurestaticapps.net/watch-guide)
  in separate clean sessions. Record the final origin. A redirect to
  BattleLedger leaves the Azure origin unverified. Select Strive explicitly.
  Expect standby while the guide is empty. Record read failures as unknown.

## During separately approved monitoring

1. **Junes operator** checks the [current roster and monitoring requirements](../../Sengoku-Junes/docs/continuous-programming.md#independent-work).
   Confirm readiness, fresh successful cycles and database connection headroom.
   An empty cycle can succeed. Apply the current emergency-stop plan if needed.
2. **Operator** correlates fresh, embeddable Twitch coverage, the enabled
   Strive game and a matching active streamed set with Start.gg and Worker
   evidence. Check the [eligibility rules](../../Sengoku-Junes/src/Junes.Application/BroadcastEligibility.cs)
   for the set ID and start time. A queued set, title or active bracket alone
   cannot establish eligibility. Public responses omit the source key and set ID.
3. **Operator and frontend** compare the public reads above in sequence.
   Match `/live` → `items[]` against `/guide` → `kind: live` and `live[]`
   by provider `twitch`, login `key` and the same `sessionId`. Check the
   expected broadcaster, `evidence: startgg-active-set` and
   `verifiedAt <= serverTime < expiresAt` against each response's own clock.
   Record both times and recheck a transition between samples. The viewer
   uses only the guide to choose programming. Keep the separate live read
   out of the player. No credentials go to public Junes reads.

## Viewer checks on both origins

- [ ] **Entry and switch.** Once the guide confirms eligibility, verify the
  selected Strive row updates without a reload. Record time from the first
  live guide to moving video separately from discovery time. The visible
  guide refreshes every 30 seconds and at scheduled transitions. Unscheduled
  changes can take a poll plus request time. Do not switch a viewer away
  from a different selected game.
- [ ] **Desktop.** Confirm one official Twitch player for the returned login,
  with `parent` matching the current hostname. Observe advancing Strive footage
  and the correct broadcast. A Live label, player frame or provider link alone
  cannot pass this check. Verify muted entry, sound on deliberate selection,
  retained explicit mute, blocked-start recovery if encountered, resizing,
  fullscreen and exit. Never seek a live stream to a replay offset.
- [ ] **Pop-out.** Move the selected stream into the separate
  player. Confirm one advancing Twitch embed with the correct parent and
  session while browsing another tab. Verify sound, narrow-window fallback
  and return to the current channel. Hide the pop-out itself and verify
  playback stops until a fresh guide is available on return.
- [ ] **Phone width.** At 390px portrait, verify the lineup and Schedule fit.
  Below 400×300 of usable Twitch player space expect the correct Open on
  Twitch link. Test a larger layout or fullscreen that meets both dimensions
  and record whether playback starts. Distinguish emulation from a real phone.
- [ ] **Refresh and exit.** Check a background guide refresh preserves an
  eligible session. Hide the tab and return. Require a fresh guide before
  playback resumes. When the stream goes offline, expires or is withdrawn,
  the old player must stop. Check the earlier of `nextTransitionAt` and the
  60-second freshness limit even if the version is unchanged. An invalid or
  failed read should show recovery without stale media.
- [ ] **Return to programming.** If Twitch takes over a Strive replay, confirm
  the replay stops. When live coverage ends, follow a fresh guide.
  For `replay`, check the current slot at its Junes offset, even if the slot
  changed during coverage. For `empty` or `reserved`, expect standby. Never
  restart an expired recording. Record takeover and timed rejoin separately
  so an absent replay at either boundary stays unobserved.

## Closeout and handback

At the #235 cutoff or earlier stop, record the final claim and expiry.
Recheck both public reads for removal of that session and verify the selected
game follows the current guide. A timeout cannot establish removal. The
continuous run extends beyond #235. Leave Worker operations to the owner
and Junes operator under the [current stop plan](../../Sengoku-Junes/docs/continuous-programming.md#controls-and-acceptance).

Record only public identifiers, UTC times and sanitized outcomes. Keep raw
payloads, credentials, provider media URLs and private operator evidence out
of Git. Use one viewer row per origin and viewport.

| Evidence | Result to record |
| --- | --- |
| Approval and discovery | Owner decision, window, revisions, first new cycle, game and active-set evidence |
| Public selection | Both server times, guide version and kind, provider, key, broadcaster and session IDs, verification and expiry |
| Viewer | Origin, build, browser, viewport, first moving video, audio, fullscreen, fallback, refresh and exit |
| Closure | Last live and first absent times, final guide and UI, any emergency stop, open issues and owner |

Mark live playback **verified** only when the qualified session matches both
public reads and real playback is observed. Record missing coverage as
**unobserved** and keep the [P0 check](mvp-priorities.md) open. Report a
discovery or eligibility discrepancy to Junes, a catalogue discrepancy to
Backend, and a correct guide with a wrong or failed player to Frontend.
