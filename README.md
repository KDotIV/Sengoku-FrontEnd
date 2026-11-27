# SengokuFrontendWeb

Angular 22 frontend. Use Node 26 (matching CI and `.nvmrc`), or a compatible Node 22.22.3+/24.15.0+ release. Node 20 cannot run this Angular CLI. Run `npm ci` after selecting Node.

## Development server

Run `npm run dev:https` and open `https://localhost:4200/`. The application reloads when source files change. The development configuration proxies `/api`, `/health`, `/_local`, and `/assets/game-headers` to the isolated local Provider on port 7028. See [local browser testing](docs/local-browser-testing.md) for backend startup, certificates, and repeatable browser tests.

The production build continues to use the QA Provider configured in `src/environments/environment-api.prod.ts`; the local proxy is used only by the development server.

Event Feeds is routed at `/feeds`, with catalogue previews, Discord webhook setup, My Subscriptions, delivery history, and unsubscribe. Twitter / X, Instagram, and email with Excel are planned UI options awaiting backend support. See [feed destinations](docs/feed-channels.md).

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Running unit tests

Run `npm test` for watch mode or `npm run test:unit` for one ChromeHeadless run. If Chrome is not discovered, set `CHROME_BIN` to its executable path.

## Running end-to-end tests

Start the isolated backend harness, then run `npm run test:e2e:local`. This starts its own HTTPS Angular server and uses installed Chrome. Keep port 4200 free. The browser test covers login/session persistence, feed API writes, CSRF rejection, conflicts, captured Discord delivery, cleanup, and logout. It is restricted to loopback and must never target QA. Details are in [local browser testing](docs/local-browser-testing.md).

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

## Registration and BracketRunner

See [the integration handoff](docs/registration-bracket-runner-integration.md) for supported frontend flows, API contracts, backend blockers, and verification steps.

## Account and BracketRunner integration

See [the current frontend completion report](docs/frontend-e2e-completion.md) for the before/after comparison, search/import contracts, and deployment acceptance checks. Local cookie-authenticated testing uses the same-origin development proxy; the isolated harness does not need a CORS change.
