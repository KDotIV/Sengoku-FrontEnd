# Local browser integration

## Prerequisites

- Node 26, matching `.nvmrc` and CI. Angular also accepts Node 22.22.3+ or 24.15.0+ within those major versions. Check `node --version`; an older Node earlier in PATH will prevent both build and tests.
- `npm ci` in this frontend checkout and an installed Google Chrome browser.
- A backend checkout with .NET 8, PowerShell 7.4+, PostgreSQL 18 server tools or Docker, and its private database fixtures. Follow that checkout's `docs/local-testing.md` to import fixtures if needed. No fixtures or backend credentials belong in the frontend repository.

## Start the isolated backend

In a terminal at the backend checkout:

```powershell
pwsh ./scripts/Start-LocalEnvironment.ps1
```

Wait for `Local Provider` on port 7028. The launcher creates a disposable local database and substitutes Start.gg, Discord and Service Bus transports. It uses synthetic login `admin@local.test` / `LocalOnly-12345!`. Stop it with Ctrl+C so the launcher shuts down the database it owns.

## Interactive development

In a second terminal at the frontend checkout:

```powershell
npm run dev:https
```

Open `https://localhost:4200/feeds`. Angular generates a development certificate, so the browser may show a certificate warning. Accept that certificate exception only for this local development origin, or supply your trusted localhost certificate using Angular's `--ssl-cert` and `--ssl-key` flags. Do not disable browser certificate checks globally or change the system trust store for the backend's temporary certificate.

The development API base is `/api`. `proxy.local.json` forwards API calls, public health checks, local message captures and game headers to `https://127.0.0.1:7028`. The browser sees one HTTPS origin, retains Secure/HttpOnly cookies, and does not need CORS permission from the harness. The proxy accepts the harness's temporary certificate only on its fixed loopback target (`secure: false`). It never forwards to Dispatcher or QA and is not part of the production build. Production still uses the configured QA Provider URL.

Sign in from Event Feeds, browse the catalogue, select a preview, and subscribe with Discord. Use My Subscriptions to reconnect, refresh delivery history, or unsubscribe. The local harness advertises webhook connections; OAuth is hidden when unavailable. Captured digests are available through `https://localhost:4200/_local/messages`; `/health/ready` is also proxied. See [feed channels](feed-channels.md) for supported and planned destinations.

## Repeatable browser verification

Leave the isolated backend running. Stop any frontend server on port 4200, then run from the frontend checkout:

```powershell
npm run test:unit
npm run test:e2e:local
```

The Playwright configuration starts and stops its own Angular HTTPS server, launches installed Chrome headlessly, and creates an isolated browser context. It accepts self-signed HTTPS only in this local test context. No browser download or global certificate setting is required. Traces are disabled so request tokens and connection payloads are not retained in trace archives. Output under `test-results/` is ignored.

The browser test first checks the harness-only `/_local/messages` endpoint before writing. It verifies:

1. Anonymous feed access is rejected; login through the Angular form succeeds.
2. Refresh restores the account, including `isAdmin`; session and CSRF cookies remain Secure/HttpOnly.
3. Preview without a CSRF token is rejected.
4. Definition creation, versioned PUT and stale-version 409 work from the browser origin.
5. The routed Angular screen defaults to Discord; email with Excel is visibly planned and cannot be configured. Subscribe and connect a webhook through the UI using the local Discord stub, then verify the secret field is cleared.
6. Synthetic tournament intake yields a Sent delivery, a two-game preview, and a captured digest with game artwork available. The UI displays both game sections and delivery history; desktop and 390px mobile layouts are checked for horizontal overflow.
7. My Subscriptions displays the connected destination. Unsubscribe through the UI and confirm that the shared definition remains intact; test-created definitions are removed.
8. Logout clears the app's authenticated view and subsequent protected requests return 401.

User actions run through Angular components and `FeedsService`. Browser-origin `fetch` only prepares admin fixtures and verifies server state, CSRF rejection, and optimistic concurrency. Angular tests also cover payloads, credentials, session changes, recovery after ambiguous writes, popup blocking/closure, bounded OAuth polling, previews, and contextual errors. Real Discord transport and OAuth still require QA acceptance with an authorized destination; local external transports are stubs.

By default the browser test owns the frontend server. To test against a deliberately started local frontend instead, set `PLAYWRIGHT_REUSE_SERVER=1`. The backend remains separately managed by its launcher.

The backend limits account-entry operations to ten per minute. Tests use one worker and no automatic retries. If rerunning after a failed attempt returns 429, allow the rate-limit window to expire before explicitly rerunning. Do not weaken the server limit.

The admin workflow also opens `/feeds/admin`, creates and edits a Daily feed, induces a real version conflict through a concurrent API write, retains and saves the reviewed draft, and deletes the feed. It loads a researched starter, creates a calendar edition, handles another real conflict, preserves a concurrently assigned parent Start.gg ID, reloads the version after saving, and withdraws the edition. Calendar cleanup uses `active: false`; the disposable database server is stopped with the harness (ignored files remain for diagnosis). A shared test fixture leaves a full minute between workflows to respect account-entry limits. Traces remain disabled.

The league workflow starts at `/leaderboards/900021/register` with a profile that has no local player. It previews the profile, creates/signs into an account, returns to the league, verifies Start.gg, and joins using the session's local identity. It deliberately drops a successful write response and recovers through a membership read, checks idempotence, reload/sign-in return destinations, inactive leagues, and another account's isolated membership. The local harness now seeds two synthetic leagues and stubs Start.gg identity/token responses. Only the browser's external consent navigation is intercepted; the actual Provider callback validates its session-bound OAuth state. Start.gg and Discord external consent/transport still require separate QA acceptance.

Run the full suite against a fresh disposable harness database: the newcomer fixture becomes linked during the league test and is deliberately not destructively unlinked afterward. Restart the harness before repeating that workflow. No synthetic account or membership is written to QA.

## TV_FGC Admin with paired local services

The [TV_FGC workflow](../e2e/local/tv-admin-workflow.spec.ts) is skipped by default.
Use it only during an approved, isolated rehearsal with Backend and Junes.
The ordinary local feed harness alone cannot serve this test.

1. Coordinate a fresh synthetic Junes 023 fixture and a disposable Provider
   using the [operator runbook](../../Sengoku-Backend/docs/tv-fgc-operator-controls.md#start-the-two-local-hosts).
   Wait for both readiness messages. Leave the control version at zero and
   reserve all decisions for the browser. Keep the private connection file
   with the services. Do not copy it into the frontend or use a hosted URL.
2. Leave port 4200 free and `PLAYWRIGHT_REUSE_SERVER` unset. From the frontend
   checkout, run only the paired workflow in a new PowerShell session.

   ```powershell
   $env:SENGOKU_LOCAL_TV_ADMIN = '1'
   try { npm.cmd run test:e2e:local -- tv-admin-workflow }
   finally { Remove-Item Env:SENGOKU_LOCAL_TV_ADMIN }
   ```

3. Before login, the test checks both local readiness files, Provider's
   loopback target and the isolated synthetic dataset. It blocks direct
   Junes and external browser requests. The two tabs share one synthetic
   Admin session and submit real Provider requests through Angular.
4. The test reviews the protected SF6 reservation and previews a five-minute
   move for Tekken 8 and Tōkon across different Eastern dates. A reservation
   spanning midnight may add a third date to the affected segments. Marking Strive
   delayed from the other tab should enable a backup replay while retaining
   the reservation. The stale commit must return 409 with no changes.
   A new preview and confirmation must move both reservations exactly once
   and leave six other schedules untouched. It also checks synchronization,
   receipt recovery after reload and access after sign-out.
5. Compare the two receipts and affected schedules with the services before
   shutting down both disposable hosts. If a write outcome is unclear, inspect
   receipts first. Use a fresh fixture for another run. The local heartbeat
   and synthetic sources cannot establish hosted playback or live provider behavior.

### Include the main viewer and pop-out

For an approved repeat with both players open, set the following process
variables **before** running step 2. Use a fresh fixture for this run.

| Variable | Value |
| --- | --- |
| `SENGOKU_LOCAL_TV_VIEWERS` | `1` |
| `SENGOKU_LOCAL_TV_ORIGIN` | The disposable Junes HTTPS origin on 127.0.0.1 with its temporary port |
| `SENGOKU_LOCAL_TV_PIN` | The public SHA-256 certificate fingerprint supplied independently by the fixture operator |

The [viewer check](../e2e/local/tv-correction-viewers.ts) opens two anonymous
browser contexts before the preview. Opening the compact route directly keeps
both players mounted. The regular Pop out button transfers playback to the
other window. The test forwards only allowlisted anonymous GETs to the pinned
loopback fixture and simulates the media player. Admin writes stay with Provider.
Never supply the gateway key or the private connection file to this adapter.

Compare the Tekken 8 entry in both Schedule dialogs before preview and
after each player's ordinary guide refresh, even if the upcoming slot is
on the next Eastern date. Verify the new start, retained correction and
advancing replay offsets with the same muted frame and no additional seek.
Check the two public weekly projections separately because development
disables weekly reads. Close the test shell after the run and confirm
shutdown with both services.

See the [Admin results](tv-fgc-delayed-brackets.md#connected-admin-browser-check)
and [paired viewer results](tv-fgc-delayed-brackets.md#connected-two-viewer-check).

## Local SDK troubleshooting

On this workstation, .NET SDK 11.0.100 produced a duplicate Blazor static-asset endpoint error while building `LocalEnvironment`. Building the solution with installed SDK 10.0.402 succeeded. To reproduce that workaround without changing the backend's SDK policy, create an ignored temporary directory containing `global.json` with `{"sdk":{"version":"10.0.402","rollForward":"disable"}}`, run `dotnet build <absolute-backend-path>/SengokuProvider.API/SengokuProvider.API.sln -m:1` from that directory, then run `tests/Run-LocalTests.ps1 -Serve -NoBuild` from the backend checkout. Use an SDK actually installed on your machine. If Ctrl+C stops the APIs but leaves the owned PostgreSQL process running on Windows, identify that run's `.local-e2e/run-*/postgres` directory and stop only that cluster with `pg_ctl -D <verified-cluster-path> -m fast -w stop`.

## Client conventions

- Use `FeedsService` with `feeds.models.ts`. Feed and subscription GUIDs are independent; league numbers are rejected. The old league subscription action was removed because no league-to-feed mapping exists.
- Use the shared `UserService` credentialed GET and protected POST/PUT/DELETE helpers. They acquire CSRF, clear expired sessions, and invalidate a rejected token for the next explicit action. They do not replay writes. A write waiting for CSRF stops if the account changes.
- Definitions use `expectedVersion`; webhook connections use the subscription's `expectedVersion`; calendar edits use `version`. Reload after conflicts and after calendar saves, retaining the user's draft.
- Pass `feed`, `feed-admin`, or `discord-connect` to `apiErrorMessage`. Only bracket imports use Start.gg ownership advice. Server error bodies and webhook URLs are not logged by the client.
- Keep API timestamps as strings; use `parseUtcDate` at the display boundary for UTC fields. Explicit offsets are honored and offset-free database UTC receives a single `Z`. Calendar inputs require an explicit offset. Missing bracket times stay null.
- League season start/end fields are calendar dates, not UTC instants. Preserve `YYYY-MM-DD` and format with `CalendarDatePipe`; see [league read contracts](league-read-contracts.md).
- Connection callback processing belongs to Provider. There is no client-side OAuth callback, pause/resume, or send-now endpoint. OAuth availability comes from options; `deliveryEnabled` does not prove worker health.

## Validation on November 27, 2026

Batch three passed the production build, 110 Angular unit tests, browser-test TypeScript checking, and both local Chrome workflows using Node 24.22.3. This includes administration, calendar conflicts, and real non-admin API rejection; see [feed administration](feed-administration.md). Browser tests exercise the actual local Provider/Dispatcher and PostgreSQL, with external transports replaced by the backend harness. Desktop and mobile screenshots were reviewed. No backend source changes were required.

Batch four adds the companion backend membership endpoint and local fixtures described in [the handoff gap review](backend-handoff-gap-review.md). The frontend suite now has 123 passing tests. All six backend regression harnesses passed, including session ownership, CSRF, verified identity, idempotent membership and inactive/expired/missing-league checks. Start.gg requests have individual timeouts and a ten-minute wall-clock consent deadline.

Final batch-four verification: production build, browser-test TypeScript checking, all 123 Angular tests, all six backend regression harnesses, and all three local Chrome workflows passed. Desktop and mobile league screenshots were reviewed. The local servers and owned database clusters were stopped after testing. Real-provider QA and the other remaining items are listed in the handoff gap review.

## Batch five

The shared game catalogue adds Tekken 7 and Tag Tournament 2 to Tournament Finder, keeps the newer game IDs, and supplies league/feed labels from the same source. Feed options still restrict available subscriptions. The local league browser workflow now also checks anonymous legacy requests (401), non-admin shared writes and cross-account actions (403), the retired registration endpoint (410), the expanded game picker and real Provider artwork URLs.

Backend `LegacyLeagueChecks` exercises all protected legacy actions through real session/CSRF middleware with workflow spies, so denial is checked before any downstream action. It covers admin access, role revocation, personal and organization ownership, safe errors and invalid commands. This is independent of external Discord/Start.gg services. See the updated [handoff gap review](backend-handoff-gap-review.md) and the backend's `docs/legacy-league-authorization.md` for compatibility changes.

Validated November 27, 2026: production build, browser-test TypeScript checking, 128 Angular tests, all six backend regression harnesses, and all three local Chrome workflows passed. The expanded mobile game picker was visually reviewed. The backend build used SDK 10.0.402; browser/frontend tooling used Node 24.22.3. No QA data or real external notifications were used.

## Batch six

The local backend now also seeds `900023` (a multi-game league with best-N results, a tied score, zero entrants and unknown bracket times) and `900024` (unknown season dates and empty schedule/standings). `LeagueReadChecks` runs real anonymous HTTP checks before the local harness starts serving: date/null serialization, actual bracket times, result limits 1/3/4, wire names and 400 validation. These fixtures and checks exist only in the loopback-guarded test executable.

The fourth Chrome workflow, `league-read-workflow.spec.ts`, checks real API data, season-date stability in Los Angeles and Tokyo, actual bracket-time conversion, separate game standings, and desktop/mobile layout. It then overrides only read responses to exercise pending, error, empty, retry and rate-limit states, including a schedule failure that leaves standings visible. Invalid IDs, missing leagues and direct-link metadata recovery are covered. This read-only workflow can be repeated without resetting the newcomer membership fixture.

Validated November 27, 2026: 141 Angular tests, production build, browser-test TypeScript checking, all six backend regression harnesses, the new real-API league checks, and all four local Chrome workflows passed. The production initial bundle is 489.36 kB after lazy-loading catalogue/details, within the existing budget. The legacy score-update calculation remains a documented follow-up in the [handoff gap review](backend-handoff-gap-review.md).
