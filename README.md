# SengokuFrontendWeb

Angular 22 frontend. Use Node 26 (matching CI and `.nvmrc`), or a compatible Node 22.22.3+/24.15.0+ release. Node 20 cannot run this Angular CLI. Run `npm ci` after selecting Node.

See [MVP priorities](docs/mvp-priorities.md) and the [monitoring tracker](docs/audience-monitoring-plan.md) for the private Azure workbook, service handoffs and remaining capacity checks. The workbook counts network addresses. Browser and playback reporting are outside this MVP.

## Development server

Run `npm run dev:https` and open `https://localhost:4200/`. The application reloads when source files change. The development configuration proxies `/api`, `/health`, `/_local`, and `/assets/game-headers` to the isolated local Provider on port 7028. See [local browser testing](docs/local-browser-testing.md) for backend startup, certificates, and repeatable browser tests.

The production build continues to use the QA Provider configured in `src/environments/environment-api.prod.ts`; the local proxy is used only by the development server.

Event Feeds is routed at `/feeds`, with catalogue previews, Discord webhook setup, My Subscriptions, delivery history, and unsubscribe. Twitter / X, Instagram, and email with Excel are planned UI options awaiting backend support. See [feed destinations](docs/feed-channels.md).

Administrators can create/edit/delete shared feeds and manage major-calendar editions at `/feeds/admin`, including version-conflict review and researched starter drafts. See [feed administration](docs/feed-administration.md).

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Running unit tests

Run `npm test` for watch mode or `npm run test:unit` for one ChromeHeadless run. If Chrome is not discovered, set `CHROME_BIN` to its executable path.

## Running end-to-end tests

**TV_FGC** keeps the existing `/watch-guide` URL, pop-out links and saved channel preferences. Run `npm run test:e2e:watch-guide` for the synthetic viewer and preview checks on loopback port 4282. The [design preview](docs/watch-guide-design-draft.md) at `/watch-guide/preview` uses fictional programming.

The [TV_FGC completion handoff](docs/watch-guide-integration-handoff.md) separates existing Junes contracts, remaining schedule and source-request requirements, and frontend playback acceptance.

Run `npm run test:e2e:vip` for synthetic VIP and TV_FGC Admin browser checks on loopback port 4281. No backend is started.
For TV_FGC Admin verification through both disposable services, use the
[paired local Chrome workflow](docs/local-browser-testing.md#tv_fgc-admin-with-paired-local-services).

Run `npm run test:e2e:feeds` for configurable-cooldown browser checks. This suite intercepts API requests with synthetic contracts on frontend port 4280 and needs no backend. See [cooldown integration](docs/feed-cooldown-integration.md) for the supported policy and deployment acceptance.

Run `npm run test:e2e:bracket` for the BracketRunner browser acceptance suite. It uses synthetic API responses and its own loopback server on port 4275; no backend is required. See [BracketRunner snapshots](docs/bracket-runner-snapshots.md) for behavior, test coverage, and deployment prerequisites.

Start the isolated backend harness, then run `npm run test:e2e:local`. This starts its own HTTPS Angular server and uses installed Chrome. Keep port 4200 free. The browser test covers login/session persistence, feed API writes, CSRF rejection, conflicts, captured Discord delivery, cleanup, and logout. It is restricted to loopback and must never target QA. Details are in [local browser testing](docs/local-browser-testing.md).

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

## Backend integration status

[TV_FGC Admin](docs/tv-fgc-delayed-brackets.md#admin-activation-december-20-utc) is enabled at `https://battleledger.io/admin/tv-fgc`. Provider verifies the exact origin and current administrator session. Use the [local operator runbook](../Sengoku-Backend/docs/tv-fgc-operator-controls.md) for isolated schedule changes. Keep hosted verification read-only.

Admins can manage VIP sources at `/admin/vip-sources` using the existing Provider session/CSRF and versioned PUT contract. Configure the public Junes API origin for enabled game options; see [VIP setup and handoff](docs/vip-source-admin-integration.md).

Start with the [current cross-repository context](docs/current-integration-context.md) for the December 6 revision map, Backend/Junes handoffs, accepted features, known gaps and verification boundaries.

Frontend/backend ownership rules are in [AGENTS.md](AGENTS.md). The [BracketRunner live Start.gg handoff](docs/bracket-runner-live-startgg-handoff.md#completed-integration-and-acceptance-evidence) records the completed Can Opener/Lucky integration, live acceptance evidence, and deployment limits. See [snapshot behavior and verification](docs/bracket-runner-snapshots.md) for the frontend contract.

League registration at `/leaderboards/:leagueId/register` supports Start.gg profiles without a local player through account creation and verified linking. It requires the companion authenticated membership endpoint in the backend checkout. See [the handoff gap review](docs/backend-handoff-gap-review.md) for contracts, completed batches, remaining gaps and deployment acceptance.

Batch five restricts legacy league writes by role and ownership, retires the old registration route, shares one game presentation catalogue across finder/leagues/feeds, and removes unused runner services and the placeholder overlay. The backend Core Postman collection includes the required CSRF handling.
