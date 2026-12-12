# VIP source administration — frontend integration

December 6, 2026. Frontend-only implementation against Provider
`docs/vip-admin-integration.md` at Backend `190fa9b` and Junes
`docs/vip-admin-handoff.md` / `docs/content-eligibility.md` at `c317e34`.
Junes follow-up `873f71d` updates documentation only; the reviewed contracts are unchanged.
No Backend/Junes code, configuration, migration, service, or live source was changed.
Earlier configurable-feed-cooldown work is preserved.

Completion review, December 6: frontend `3471501`, Backend `4002d572`, Junes
`738b743`. The Admin GET/PUT contract remains unchanged. New committed Junes
handoff evidence supplies the QA public origin, schema-5 rollout and authenticated
registry-read results below. These are owner-recorded results, not probes rerun by
this frontend documentation task.

## Route and access

`/admin/vip-sources` is lazy-loaded. Navigation and the account-page entry appear
only for session-derived administrators. Direct anonymous access offers the existing
sign-in flow with this exact allowlisted return destination. Regular users make no
VIP registry requests. The component uses the existing Admin access pattern and
`UserService` for credentialed reads and CSRF-protected PUTs. Server authorization
remains authoritative; 401/403 removes editing access and requires a session recheck.
Identity/role changes cancel pending subscriptions and discard protected drafts.

Owner clarification: only administrators add or manage VIP sources. Other users
must use a separate data-add request form for their Twitch or YouTube channels,
followed by administrator review. That request workflow is not the admin editor
and does not grant VIP status or automatically create/enable a source. The current
codebases have no submission/review contract; the form is not implemented. See the
[Backend channel-request handoff](vip-source-request-handoff.md).

## Existing contracts and editing behavior

- GET `/api/admin/vip-sources` returns at most 100 complete versioned definitions.
- PUT `/api/admin/vip-sources/{key}` creates at version 0 or replaces at the last
  returned version. The response is the complete definition at version + 1.
- The client validates complete responses and rejects missing required fields,
  duplicate keys, unsafe identities, or mismatched save acknowledgements. It sends
  only published fields, including explicit false/zero and the full windows array.
- The source key is immutable in an existing editor. Provider kind and canonical
  identity, name, timezone, enabled state and 0–21 local weekly windows are editable.
  Sunday is 0; times retain HH:mm; durations are whole minutes 1–1440. Game selection
  uses Junes game IDs, not provider category IDs. Unknown game is explicit null.
- New sources start disabled. Enabling a source does not itself establish provider
  liveness, game assignment, approved content, or active Worker polling.
- A 409 retains the draft, reloads the registry and compares all fields/windows.
  The administrator chooses saved values or explicitly rebases the draft to the
  current version. Reserved-key conflicts do not fabricate a replacement record.
- Transport/timeouts/5xx and invalid acknowledgements trigger a registry read, never
  automatic PUT replay. A matching key after an uncertain create is compared as
  the saved source. Failed recovery blocks writes until a read succeeds.
- Confirmed saves reload the current entry/version. If that read fails or the saved
  entry is missing, the editor offers reload only rather than enabling another create.
- Disable asks for confirmation and sends the last loaded full source with
  enabled=false and its version, leaving saved windows intact. The confirmation
  explicitly states that unsaved edits are discarded. There is no DELETE request.
- Error messages are bounded frontend copy, not raw Problem Details, HTML or
  upstream response text. Registry drafts are memory-only. No gateway credential,
  session cookie value, CSRF token, owner ID or role header is stored in form data.

## Public game catalogue configuration

The handoff requires public Junes GET `/api/tv/channels`, returning
`[{gameId, name}]`. This uses HttpClient without credentials or CSRF and is independent
of the authenticated Provider API. No internal Junes gateway is exposed to the browser.

Junes `738b743` now publishes the QA API origin
`https://sengoku-junes-api-qa.azurewebsites.net` in
[its handoff](../../Sengoku-Junes/docs/vip-admin-handoff.md#public-channel-endpoints-and-watch-guide).
This supersedes the earlier unavailable-origin note. Its recorded GET/OPTIONS
checks permit the two agreed BattleLedger HTTPS origins without credentials and
deny CORS permission to an unapproved origin. No localhost origin was added.
The Worker address is not a substitute, and QA is not an asserted production target.

December 12 update. The VIP editor and connected Watch Guide now share
`WatchGuideService.channels()`. The production build sets `junesApiUrl` to the
public QA HTTPS origin above. Development uses `/junes` through the GET-only
[dev proxy](../proxy.development.cjs) which discards local headers and response
cookies. Provider still uses its existing local proxy. Rebuild after changing
the origin. The synthetic browser suite exercises game selection, preserving a
saved ID on catalogue failure, conflict recovery and disable. The
[December 12 deployment](watch-guide-integration-handoff.md#december-12-deployment-results)
verified public catalogue reads on both origins. Authenticated editor
acceptance remains open. The [Strive pilot](watch-guide-twitch-pilot.md)
uses a tournament source and requires no VIP edit.

With no origin, failed CORS/network access, or invalid catalogue response, the editor
shows game options unavailable and offers an explicit reload. It preserves existing
game IDs and permits Unknown game; it never silently converts a saved assignment to
null. Once configured, only returned enabled games are offered as new choices. The
server remains authoritative for validating membership, including saved stale IDs.

## Backend/Junes handoff and acceptance prerequisites

No new browser DTO or endpoint is needed for the existing VIP editor. Member
submissions still need the separate [channel request contract](vip-source-request-handoff.md).
Owners should verify the following in an authorized environment before deployed acceptance:

1. Verify the deployed Admin picker loads the same public catalogue as Watch
   Guide. Keep the request anonymous. Development already uses the GET-only proxy.
2. Junes `738b743` records authenticated Provider-to-Junes registry GET and revoked
   session denials. This is non-browser read evidence; complete browser session,
   write/CSRF and persisted-version acceptance separately with server-only credentials.
3. The [Junes deployment record](../../Sengoku-Junes/docs/worker-azure-deployment.md)
   reports schema 6 with discovery disabled. Verify the target before acceptance.
   Any source change or broadcast activation needs its own authorization.
4. Verify an authorized Admin can list/create/edit/disable, sees effective versions
   after reload, and can reconcile stale/uncertain saves. Verify ordinary, expired
   and revoked sessions remain denied, and missing/invalid CSRF cannot save.
5. Verify game options and saved assignments against the deployed Junes catalogue,
   including explicit unknown assignments and window timezone/DST behavior.

Existing edge case: `Junes.Application/VipServices.cs` checks enabled game membership
on every save, including disabled sources. An unchanged window pointing to a newly
disabled game can therefore cause disable to return 400. The editor preserves the
fields, reports rejection and lets the Admin explicitly change/remove the assignment
then save with enabled unchecked. It does not bypass the check or erase windows.
If disabling must always succeed without changing historical assignments, that is a
separate backend-owned behavior decision and needs an updated handoff/test contract.

## Verification boundary

The service tests exercise UserService/HTTP contracts with synthetic responses.
Component tests cover access, identity changes, validation, versions and recovery.
`npm run test:e2e:vip` uses an isolated loopback Angular server on port 4281 with
intercepted API responses; it does not start Backend/Junes or write real sources.
The public channels client has separate no-credential contract tests. These checks
do not certify live gateway connectivity, CORS, Junes storage or provider discovery.

All 238 frontend unit tests, the production build and E2E TypeScript compilation
passed. All five synthetic VIP
browser tests passed, including creation, conflict review, full-document disabling,
lost-response recovery and anonymous/member/revoked access. Desktop and 390px mobile
screenshots were reviewed; the mobile check found no horizontal overflow.
The build retains the existing BracketRunner player-card CSS budget warning.

The public Watch Guide is separate from this editor. The owner's follow-up design
review is recorded in [current integration context](current-integration-context.md#watch-guide-design-review--december-6).
