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

## Client conventions

- Use `FeedsService` with `feeds.models.ts`. Feed and subscription GUIDs are independent; league numbers are rejected. The old league subscription action was removed because no league-to-feed mapping exists.
- Use the shared `UserService` credentialed GET and protected POST/PUT/DELETE helpers. They acquire CSRF, clear expired sessions, and invalidate a rejected token for the next explicit action. They do not replay writes. A write waiting for CSRF stops if the account changes.
- Definitions use `expectedVersion`; webhook connections use the subscription's `expectedVersion`; calendar edits use `version`. Reload after conflicts and after calendar saves, retaining the user's draft.
- Pass `feed`, `feed-admin`, or `discord-connect` to `apiErrorMessage`. Only bracket imports use Start.gg ownership advice. Server error bodies and webhook URLs are not logged by the client.
- Keep API timestamps as strings; use `parseUtcDate` at the display boundary for UTC fields. Explicit offsets are honored and offset-free database UTC receives a single `Z`. Calendar inputs require an explicit offset. Missing bracket times stay null.
- Connection callback processing belongs to Provider. There is no client-side OAuth callback, pause/resume, or send-now endpoint. OAuth availability comes from options; `deliveryEnabled` does not prove worker health.

## Validation on November 27, 2026

Production build, 95 Angular unit tests, browser-test TypeScript checking, and the local Chrome integration workflow passed using Node 24.22.3. The browser workflow exercised the routed feeds screen and actual local Provider/Dispatcher and PostgreSQL, with external transports replaced by the backend harness. Desktop and mobile screenshots were reviewed. No backend source changes were required.
