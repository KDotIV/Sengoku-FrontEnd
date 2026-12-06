# BracketRunner: competitor context and team/clan tags

Status: **backend handoff for additional UI data; no backend implementation is authorized by this document.** This follows the accepted completed-history contract in backend `4405c3f` and frontend `719841d`. It does not invalidate that completed-run acceptance.

## Agreed presentation

The selected Portrait dossier / Blended row design places the tracked player's dossier across the full width above **Competitor Path**. Desktop shows three opponents with soft shared shadows and horizontal arrow navigation. Mobile shows one compact dossier with vertical transitions, up/down controls, and expandable player history. Browsing advances one card, stops at the ends, and never advances automatically. Completed runs use actual played sets, preserving separate rematches and grand-final resets.

The event and tracked player now share a compact summary: phase/pool, state, placement and run record accompany the identity, top games remain visible, and best placements expand under **Player history**. Snapshot-captured/published-start timestamps and the redundant completed-run explanation are removed. This presentation change uses the existing contract and adds no backend requirement.

Team/clan tags appear beside the gamerTag, for example **ONi | Kaze**, for both the tracked player and opponents. The tag remains a separate data field. Missing tags produce just the gamerTag.

Replace “Step 2 · Option 1 of 2” with the opponent's published phase/pool and current round, followed by who they must beat to meet the tracked player. Distinguish their **current round** from the **potential meeting round**. A potential meeting remains conditional on both players advancing.

The frontend now implements this layout using the accepted snapshot contract. The user removed **“Winner of Set #…”** from the interim design. Until authoritative context is available, cards use **“Current round not published”** and **“Players to beat are not yet confirmed.”** The earlier design preview uses illustrative data; it does not establish new frontend DTO fields or prove that matchup context is currently available.

The mobile carousel has a dedicated vertical swipe strip; the card itself retains normal page scrolling. Arrow buttons support keyboard use, reduced-motion preferences are honored, and tracked/opponent histories expand on mobile. Browsing changes only local presentation and makes no API requests. Reads of the same capture preserve the selection; a different capture resets it. Completed sets each get a carousel entry, reusing dossier data without combining rematches. Active captures with played history can switch between upcoming and played opponents.

## Verified current contract

- `BracketSnapshot` supplies the tracked pool's `phaseId`, `phaseGroupId`, `phaseName`, and `poolName`.
- `BracketPathEntry` supplies `entrantId`, `playerLink`, `gamerTag`, `pathStep`, `pathSetId`, `pathSetIdentifier`, and `sourceSetIdentifier`. It does not supply a candidate's current round label, a potential meeting round label, or an explicit prerequisite-opponent chain.
- `BracketPlayerChoice` includes an optional `prefix` for lookup. `BracketPlayerCard`, used for the tracked and opponent dossiers in public snapshots, has no separate prefix field.
- `BracketPlayedSet` already supplies actual phase/pool identity, round labels, opponent identity and results for completed matches. Preserve those historical semantics.

Reference the accepted backend `docs/registration-bracket-runner-integration.md` and `SengokuProvider.Library/Models/Players/BracketVictoryPathData.cs`, plus frontend [snapshot models](../src/app/services/bracket-snapshot.models.ts). The primary backend checkout may lag the accepted commit.

Set references and same-step grouping alone do not prove which named opponent a candidate must beat. In particular, a candidate's source set must not be relabeled as an opponent's prerequisite set without the backend defining that relationship. Do not parse or reconstruct this from set labels, gamerTags, card statistics, or array positions.

## Requested backend support

The backend owner should define and publish the additive contract. The following are semantic requirements, not proposed field names to implement against:

1. A structured, nullable team/clan prefix on every public player dossier, including the tracked player and historical opponents. Preserve the gamerTag unchanged and persist this context for anonymous sharing.
2. Each upcoming candidate's confirmed current phase/group identity and human-readable phase, pool and round labels. Supply potential meeting set/round separately when known.
3. Authoritative prerequisites for that candidate to reach the tracked player: ordered matches, set identities/labels, winner/loser dependency meaning, and known opponent identities with gamerTags/prefixes. Support more than one required win and unresolved feeder matches.
4. Explicit distinctions between a confirmed direct matchup, a conditional candidate, an unresolved prerequisite, and unavailable context. Include the tracked player's required progression when needed so the UI does not promise a matchup based only on the other player's wins.
5. Keep round-robin scheduling, byes, DQs, losses and grand-final resets faithful to the actual bracket format. Do not express a scheduled round-robin match as an elimination prerequisite.
6. Include this context in the saved/public snapshot. The browser must not make direct Start.gg queries to fill the gap. Preserve cooldowns, last-good retention, stable watch IDs and existing authentication flows.

## Interim frontend rules

- Use **Competitor Path** as the section title in active and completed views.
- Use “Players to beat are not yet confirmed.” for unknown prerequisite context. Do not show “Winner of Set #…”, substitute `pathStep`, or assume an arbitrary set reference identifies a prerequisite.
- Show available phase/pool context. Show “Current round not published” when the candidate's current round is unknown; do not turn a path-step number into a round label.
- Display a prefix only when supplied as structured data for that player. Do not split `opponentName` or strip text from a gamerTag to invent one.
- Keep next-opponent badges tied to confirmed returned matchups. Carousel position never determines whether someone is next.
- For completed runs, show actual set round, result and published score rather than future “must beat” copy. Reuse each opponent's dossier data across their separate match cards.

## Acceptance for the returned contract

- Two candidates from the same feeder set show the same potential meeting with accurate current rounds and named prerequisites, without suggesting consecutive matches.
- A candidate with multiple required wins shows the complete ordered chain. Unresolved feeders and missing relationships retain clear unresolved text without invented identities; feeder-set wording requires a subsequent UI agreement once the contract is available.
- Confirmed direct opponents show that they face the tracked player next; waiting, unknown and round-robin states do not fabricate prerequisites.
- Prefixes appear inline on tracked/opponent cards after generation, public GET, anonymous reload and rematches. No-prefix and legacy snapshots remain readable.
- Existing completed-run acceptance remains intact, including Lucky's eight sets, repeated Hyde matches, final placement, missing scores, separate bye and anonymous sharing.
- Backend tests cover topology/identity correctness. Frontend contract tests cover labels and fallbacks. Add live application evidence for an active bracket with known prerequisites once the backend owner provides an authorized live environment; mockup/sample data does not satisfy that check.
