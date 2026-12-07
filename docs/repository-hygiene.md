# Repository hygiene audit — December 6, 2026

The review used the 13 commits since November 6 and the actual route/import/configuration
graph. Age alone was not a removal criterion. Backend and Junes were not modified.

## Current source cleanup

- Removed the unreachable `app.module.ts` bootstrap and unused `codex-library`
  placeholder. `src/main.ts` remains the configured Angular entry point.
- Removed duplicate router/zone providers from that entry point, preserving the
  routes and event coalescing in `appConfig` and the existing XHR HTTP provider.
- Removed the unused legacy ranking service/DTOs and their obsolete unit test.
  Published standings remain authoritative; there were no result-detail consumers.
- Removed four unreferenced root SVG assets from the old scaffold. Current game
  catalogue artwork, application routes, BracketRunner imports, and the Watch Guide
  preview remain in use and were retained.

## Tracking policy

The owner explicitly retained required npm commands, test suites and deployment
tooling. `.gitignore` excludes local operational scripts, migrations/database
assets, environment secrets, private keys/certificates and browser-session captures.
It deliberately does not ignore all JavaScript/TypeScript or frontend configuration.
The sanitized loopback `playwright.local.config.ts` stays tracked and its misleading
ignore entry was removed. Private overrides and one-off audit tools belong in
ignored locations, not in that shared configuration.

Git ignore rules were checked against 22 excluded example paths and 10 retained
tooling/example paths. No tracked files matched the resulting ignore rules.

## Historical audit and removal scope

The initial local audit inspected 132 reachable commits, 807 distinct blobs and
commit messages across local branches, remote-tracking refs, stash and Codex refs.
793 text blobs were scanned with local credential patterns and entropy review;
14 binary image/icon assets were excluded from text analysis. No verified real
credential was found. Candidate matches were synthetic local password/CSRF values,
a fake Discord webhook for the loopback stub, package versions, and identifiers.
No credentials were sent to an external validator or reproduced in this report.

There were no SQL migrations or PowerShell/shell/Python operational scripts in
reachable history. The historical exclusion is exactly `/move-config.js`, an
obsolete output-copying helper introduced in 2024 and already deleted that year.
Required build/test/deployment tooling remains tracked. Source cleanup applies in
the new revision; it does not erase the history of approved product features.

History removal must be verified in an isolated copy by comparing every rewritten
commit tree with its original, permitting only the exact excluded path. Preserve
other files and local work, and publish only the intended branch with an explicit
expected-old-tip lease. Keep rewrite maps in ignored local audit output. Earlier
frontend commit hashes in dated handoffs describe the original revision history;
rewriting an ancestor changes their hashes without changing that acceptance evidence.

This scan is not a guarantee about unfetched refs, binary content, GitHub caches,
Actions artifacts or other people's clones. A published rewrite cannot remove
those copies. Existing clones/forks must not merge the old history back; preserve
unpublished work separately and migrate it onto the cleaned history. GitHub-owned
pull-request refs are read-only. See [GitHub's history-removal guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

## Validation

- App TypeScript, including unused-symbol checking, and spec TypeScript passed.
- All 284 remaining Angular unit tests passed (the one obsolete endpoint test was removed).
- Production build passed; the initial bundle is 474.80 kB. Existing component CSS
  warning budgets remain; no styling was changed during this cleanup.
- All six existing synthetic Event Feeds browser checks passed, verifying startup,
  routing and the recently accepted feed behavior. They do not establish new live
  API acceptance.

The sandbox initially blocked Chrome and Angular directory reads. Checks were
rerun with normal process access without changing browser security or backend services.
