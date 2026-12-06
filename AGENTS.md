# Sengoku frontend working agreements

## Frontend and backend boundary

This chat/repository owns frontend work. The backend checkout at
`C:\Users\fiend\source\Sengoku-Backend` is a read-only reference unless the user
explicitly authorizes backend implementation work. Backend work has separate
context and ownership; integration handoffs are the source of truth between the
repositories.

- Do not change backend code, configuration, migrations, fixtures, branches or
  worktrees, or start/reconfigure backend services from a frontend task merely
  because an integration gap is discovered.
- A request to assess the handoff, verify an integration, or fix frontend behavior
  does not authorize backend implementation. Ask for explicit backend scope only
  if needed; otherwise produce a concrete handoff and continue independent
  frontend work.
- When the API lacks required data or behavior, document the verified evidence,
  current contract, missing behavior, and acceptance criteria in `docs/`. Let the
  backend owner determine the implementation and publish an updated handoff.
- Do not implement frontend code against an invented or unapproved backend DTO.
  Clearly label any suggested contract as a proposal, not an existing endpoint.
- Do not rebuild the existing account flows. Reuse `UserService`, session/CSRF
  handling, and validated sign-in/registration return destinations.

## Verification and evidence

- Identify whether the configured backend uses real Start.gg data or synthetic
  fixtures before claiming live verification. Localhost does not imply live data.
- Separate unit/contract tests, synthetic local integration, direct Start.gg API
  reads, and the actual frontend → Provider → Start.gg → snapshot → anonymous
  sharing flow. Passing one does not prove another.
- For requested real-data checks, record the event and external player identity,
  observed lookup result, snapshot state/watch ID, and anonymous share result.
  If the necessary live backend or authorized account is unavailable, report that
  precise limitation and hand it off; do not silently reconfigure the backend.
- Do not log or commit credentials, session cookies, CSRF tokens, or private
  backend configuration. Use public, minimal evidence in handoffs.
- Preserve earlier authorized work. Revert only edits made for the current task,
  using targeted reverse patches or a reviewed backup when needed.

## BracketRunner product context

- Use the approved Portrait dossier player-card design. Opponent badges describe
  next/possible-next opponents only when the returned current path supports that.
- The approved Blended row layout puts the tracked dossier across the full width
  above **Competitor Path**: three opponents horizontally on desktop, one compact
  dossier with vertical navigation on mobile. Team/clan tags belong beside names.
  Combine event/phase/pool, status, placement and run record with the tracked
  player's identity in one compact summary. Keep top games visible; put best
  placements and their history dates behind “Player history” on every screen size.
  Omit snapshot-captured/published-start timestamps and the redundant completed-run
  explanation from that summary. Keep useful waiting/active-state explanations.
  The user removed “Winner of Set #…” from the interim design. Use “Current round
  not published” and “Players to beat are not yet confirmed.” while that context
  is unavailable; never infer it from path-step numbers or arbitrary set references.
  Prefixes must await structured snapshot data; do not split existing gamerTags.
  Additional data requirements are in the
  [matchup-context handoff](docs/bracket-runner-matchup-context-handoff.md).
- Finished brackets must support reviewing actual opponents faced, including
  losses, repeated opponents, grand-final resets, and earlier pools. This needs
  a backend-owned history contract; an empty future path is not a match history.
- Never reconstruct played matches from hypothetical candidates, infer outcomes
  from card statistics, or call a completed opponent a next opponent.
- Sponsor prefixes and gamerTags are distinct Start.gg fields. Do not strip a
  prefix heuristically or silently select a player when names are ambiguous.
- The concrete real-data case and completed acceptance evidence are documented in
  [the live Start.gg handoff](docs/bracket-runner-live-startgg-handoff.md).
  The accepted completed-run contract is in backend commit `4405c3f`, with frontend
  integration in `719841d`. The primary backend checkout may lag that commit; check
  the revision before treating its handoff as current.
- Only `playedSetsStatus: Complete` with an actual array confirms captured history.
  An empty array verifies zero matches; null or missing history remains unknown.
  Preserve server set order, separate byes from the record, and never invent scores.
