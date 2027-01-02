# TV_FGC tournament discovery for Japan and South Korea

**January 2, 2027 · Local integration on `codex/tv-fgc-jp-kr`.** Backend
and Junes exchanged a private snapshot of synthetic tournament leads
covering Tonamel, TAIYORO, Challonge and SOOP. The current workflow uses
organizer-supplied information. No vendor subscription, API key or network
access is needed for the test. People still have to check the facts and
permissions. Liquipedia is outside this work and the owner is handling contact.

## P0 handoff for rolling 14-day discovery

Backend and Junes should finish their existing tasks, checks and release
handoffs before assessing these items. Keep new work separate from submitted
PRs. Start locally with synthetic data and no new subscription or outreach.

| Owner | Starting point | Acceptance requested |
| --- | --- | --- |
| Backend · start.gg | Local tests already cover opt-in JP and KR venue searches for all eight games and worldwide online discovery. | Reuse the existing schedule. Confirm pagination, changed dates, sibling brackets and the cutoff at startup, 01:00 UTC and 13:00 UTC. Report hosted enablement separately. |
| Backend · reusable permissions | The private command requires a grant for each exact reference. | One synthetic community grant covers two allowed brackets. Reject an unrelated community, use outside the approved fields or purposes, and re-export after expiry or revocation. Preserve exact grants and keep evidence private. |
| Junes · Twitch | Known broadcaster IDs can identify calendars to evaluate. | Test recurring, moved, cancelled and duplicate entries on the exact channel. An empty or failed calendar cannot prove a missed start. Keep calendar results out of the player and planner. |
| Junes · YouTube | An uncached channel lookup currently issues both live and upcoming searches. | Account for cache hits, known video IDs, missed-start checks and existing shared demand. Report the search allowance and internal budget separately. Defer additional discovery when remaining capacity is unknown or needed by current broadcasts. |

Use the same UTC instant T throughout a run. A new bracket starting at T
belongs in the window. One starting exactly at T + 336 hours enters on a
later run. Preserve an end beyond that boundary, keep an ongoing parent
available for its later brackets and distinguish an explicit cancellation
from a missing page. The existing seven-day viewer stays unchanged.

## What each source contributes

| Source | Reference accepted for review | Access boundary |
| --- | --- | --- |
| [Tonamel](https://tonamel.com/help/create-tournament) | Public competition ID and bracket reference. Check the actual game time separately from registration or venue opening. | Keep the ID's case. Use organizer-authorized facts. [Terms, articles 9 and 12](https://tonamel.com/terms) cover copying and ownership. |
| [TAIYORO](https://taiyoro.gg/en/events) | Event ID from an English or Japanese event schedule. Two languages can refer to one event. | Its [terms](https://taiyoro.gg/ja/terms) distinguish linking from reuse. The [calendar embed](https://taiyoro.gg/ja/about) would need a separate discussion. |
| [Challonge](https://challonge.apidog.io/list-tournaments-23619739e0) | Tournament slug, including the community when present. | The tournament list is scoped to an organizer or grantor and [community](https://challonge.apidog.io/resource-scoping-1730219m0). Obtain written permission for systematic collection under the [terms](https://apps.challonge.com/terms_of_service). No API client in this pass. |
| [SOOP](https://www.sooplive.com/station/atl/post/213728047) | An organizer announcement with a separate bracket key for each qualifying day or final. | One announcement can identify several Challonge brackets. [Current stream discovery](https://developers.sooplive.com/docs/api/broad-watch) does not establish a future schedule or give TV_FGC a new player. |

No authorized general-purpose calendar export was verified for this project.
The references above are examples for people to review. The local tools
validate URL strings without fetching them.

## Review workflow

1. **Backend owns intake.** Use the Backend feature branch's
   `docs/private-tournament-leads.md` and `scripts/Review-TournamentLeads.cjs`.
   Enable only the sources being tested. Check a matching permission record,
   validity interval and reviewer evidence for each source reference. Keep
   those records in Backend. The synthetic input is
   `tests/fixtures/tournament-leads-input-v1.json` and its expected output
   is `tests/fixtures/tournament-leads-v1.json`. A reviewer still needs to
   authenticate the organizer and check the permission independently.
2. **Identify a bracket.** Preserve the native title and exact game ID.
   Distinguish the source event from its child bracket. Group references
   only after a reviewer confirms equivalence. Do not merge on a similar
   title, date or stream. Keep separate brackets at the same event distinct.
   A real start.gg parent and child can be supplied together when verified.
   Omit them when unknown. Never invent a numeric ID.
3. **Check region and time.** Record JP or KR for an in-person venue.
   For online events use the explicit competition rules. JP, KR, OCE
   and their joint scopes are supported. Count one joint bracket once.
   A broadcast language, organizer address or region grouping cannot
   establish eligibility. Keep unknown format or scope unresolved.
   Confirm both bracket bounds, convert from the organizer's stated zone
   to UTC seconds and hold missing times for review. Preserve the original
   time-zone evidence privately. The 14-day discovery horizon remains
   separate from the viewer's seven Eastern dates and five-hour timeline.
4. **Apply changes in Backend.** Keep one stable candidate identity,
   advance revisions for corrections or withdrawals and compare with the
   previous ledger using `--previous` on refresh. Keep withdrawn identities
   to prevent duplicates. Export the latest complete snapshot
   with only `reviewOnly` and `withdrawn` states.
5. **Junes owns the receiving check.** On the Junes feature branch follow
   `docs/tournament-lead-review.md`. The offline test executable accepts
   raw UTF-8 on standard input with `--check-tournament-leads-v1` and
   explicitly named sources. It accepts 1–256 candidates, 1–8 references
   per candidate and at most 1 MiB. Reject the whole snapshot on conflicting
   identities or invalid input. The reader checks a single file. Before each
   handoff, check for a newer file and any permission revocations.

## Local acceptance

| Synthetic exercise | Observed result |
| --- | --- |
| Tonamel competition and TAIYORO calendar for one Strive bracket | The Junes reader accepted Backend's example once with two references. |
| Four sources in actual Backend command output | Junes accepted two review candidates and four references. One joint JP+KR+OCE competition stayed one bracket. |
| Second bracket withdrawn at revision 2 | One review candidate and one withdrawal, same identities and four references. |
| Conflicting reference or attempted promotion | Backend rejected the duplicate before export. Junes independently rejected a conflicting snapshot and an unsupported approval state. |
| Frontend guide contract | All four source names rejected as live and replay providers. A private review ID cannot be a replay tournament ID. Planned titles allow 200 UTF-16 units. Recording titles allow 160. Keep the full native review title separate. |
| Synthetic main viewer and pop-out | Both viewers preserved the tested titles through live, standby and recovery. The lineup showed each title once. Tokyo and Seoul kept the Eastern schedule date until Eastern midnight while showing the local day. |

Run the [guide contract tests](../src/app/services/watch-guide.service.spec.ts)
with `npm run test:unit`. The [connected browser cases](../e2e/watch-guide/connected.spec.ts)
use `npm run test:e2e:watch-guide -- --grep "holds game|keeps Eastern dates"`.
They intercept guide and media requests. The private snapshot never enters
the browser. No operator, schedule or player feature was enabled for this test.

## Before using real events

- For a first permission-backed pilot, confirm what a platform or community
  may authorize across intake, retention, updates, withdrawal and display.
  Measure unique in-scope brackets added beyond start.gg, duplicate rate,
  missing times and review time per accepted bracket. Measure the proportion
  that can actually be verified
  for TV_FGC before funding an API or calendar partnership.
- Require a decision on non-start.gg identities, entrant or qualifying series
  evidence, exact stream registration, freshness and revocation before adding
  a route from private review into programming. A capacity limit or parent
  attendance figure cannot establish eight entrants for a child bracket.
  Reconcile a known start.gg child through the existing authoritative catalog.
- Preserve [Junes playback rules](watch-guide-integration-handoff.md). No
  review record can create a poll, reserve time, change priority or authorize
  playback. Only a fresh guide can select Twitch or YouTube in either viewer.
  If a source loses permission, stop using its snapshots and reconcile affected
  records privately. No deployed switch or viewer rollback is needed for this
  offline phase.
