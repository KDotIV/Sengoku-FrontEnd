# Watch Guide Twitch pilot — TNS Guilty Gear Strive #235

**December 12, 2026 status — #235 discovery staged only.** The owner confirmed
operator coverage and owns the emergency-stop decision. Activation still needs
separate owner approval under the [pilot runbook](../../Sengoku-Junes/docs/tournament-pilot.md).
Keep Junes discovery disabled pending that decision. The
[frontend deployment](watch-guide-integration-handoff.md#december-12-deployment-results)
verified YouTube replay playback. Twitch live acceptance remains open.

| Check | Expected value |
| --- | --- |
| Monitoring window | Monday, December 14, 2026, 7:30 PM to 11:59 PM EST. Start inclusive, end exclusive. In UTC this is December 15, 00:30 to 04:59. |
| [Dated Start.gg tournament](https://www.start.gg/tournament/tns-guilty-gear-strive-235/details) | Parent `982595`, main bracket `1772102`, redemption `1772103`. The tournament starts at 8 PM EST. There is no guaranteed airtime. |
| Channel and feed | Junes game `33945`, Twitch login [tampaneversleeps](https://www.twitch.tv/tampaneversleeps), broadcaster ID `32645411`. The Twitch session ID identifies the actual broadcast. |
| Junes staging | Worker `ae75286`, source file revision 4, one tournament source `tns-strive-235` bound to the parent, `gameId: null`. No program exceptions. The [December 12 inspection](../../Sengoku-Junes/docs/worker-azure-deployment.md) found no applied policy, no scheduler row for #235 and zero enabled sources. |

## Before the window

**Before the rehearsal.** On December 12 at 20:48:56 UTC the [bounded Strive
editions read](https://sengoku-junes-api-qa.azurewebsites.net/api/tv/channels/33945/editions?from=2026-12-14T00%3A00%3A00Z&to=2026-12-16T00%3A00%3A00Z&limit=100)
returned one match for `982595`, no next page, start 01:00 UTC and confirmed
monitoring end 04:59 UTC on December 15. At 20:48:57 UTC the
[live read](https://sengoku-junes-api-qa.azurewebsites.net/api/tv/channels/33945/live)
had zero items. The [guide](https://sengoku-junes-api-qa.azurewebsites.net/api/tv/channels/33945/guide)
was `empty`, version 0, with no live items, replay slots or reservations.

**Possible overlap.** The [rehearsal and demo plan](watch-guide-integration-handoff.md#rehearsal-and-demo-coverage)
allows the last replay to finish after 7 PM EST. At 7:30 PM on December 14,
read the current Strive guide again. Record the kind, version, server time,
current slot and next transition before checking for live coverage. The
December 12 samples cannot establish Monday's lineup.

- [ ] **Junes operator** follows the [pilot runbook](../../Sengoku-Junes/docs/tournament-pilot.md).
  Recheck coverage, approval, host readiness, provider connectivity, staged
  revision, actual database state and source scope. Recheck the edition across
  all pages using `nextAfter`. Route missing, duplicate or conflicting records
  to [Backend](../../Sengoku-Backend/docs/catalog-integrity-repair.md#tns-online-intake-and-junes-handoff).
  Do not repeat intake.
- [ ] **Operator and owner** review current Start.gg streams and queue against
  the latest Junes runbook. The parent binding follows changing feeds. Under
  revision 4, hold or stop for any additional feed, substitute broadcaster,
  changed provider, wrong game, shifted window or loss of coverage. Record any
  newly approved scope and revision before relying on it. No VIP workaround,
  manual replay or automatic extension.
- [ ] **Frontend** records the running build, browser, viewport and UTC time.
  Open [BattleLedger](https://battleledger.io/watch-guide) and the
  [Azure hostname](https://wonderful-rock-033284310.4.azurestaticapps.net/watch-guide)
  in separate clean sessions. Select Strive explicitly if another game is tuned.
  Expect standby while the guide is empty. Record read failures as unknown.

## During separately approved monitoring

1. **Junes operator** follows the [monitoring decision table](../../Sengoku-Junes/docs/tournament-pilot-monitoring.md#decision-table).
   Require a new persisted successful cycle within three minutes once polling
   is expected on and all claim gates are open. An empty cycle can succeed.
   Check source state, readiness and public results sequentially every two
   minutes. Recheck catalogue bounds and telemetry every ten minutes. Apply
   the runbook's earlier stop conditions immediately.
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
- [ ] **Pop-out, if deployed.** Move the selected stream into the separate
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

At the cutoff or an earlier stop, the owner and operator follow the
[stop and recovery plan](../../Sengoku-Junes/docs/tournament-pilot-rollback.md).
Record the effective stop, old process termination and final claim. Check both
public reads at expiry and again after the 180-second maximum observation
lifetime from confirmed shutdown. Confirm the pilot session disappears and
the selected game stays visible. A timeout cannot establish removal.

Record only public identifiers, UTC times and sanitized outcomes. Keep raw
payloads, credentials, provider media URLs and private operator evidence out
of Git. Use one viewer row per origin and viewport.

| Evidence | Result to record |
| --- | --- |
| Approval and discovery | Owner decision, window, revisions, first new cycle, game and active-set evidence |
| Public selection | Both server times, guide version and kind, provider, key, broadcaster and session IDs, verification and expiry |
| Viewer | Origin, build, browser, viewport, first moving video, audio, fullscreen, fallback, refresh and exit |
| Closure | Last live and first absent times, final guide and UI, operator stop confirmation, open issues and owner |

Mark live playback **verified** only when the qualified session matches both
public reads and real playback is observed. Record missing coverage as
**unobserved** and keep the [P0 check](mvp-priorities.md) open. Report a
discovery or eligibility discrepancy to Junes, a catalogue discrepancy to
Backend, and a correct guide with a wrong or failed player to Frontend.
