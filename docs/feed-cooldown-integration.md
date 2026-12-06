# Configurable feed cooldown — frontend integration and Backend handoff

December 6, 2026. Frontend-only implementation against existing Backend contract
`357be53`, reviewed at Backend `190fa9b`. No new API, backend code, migration or
configuration change is requested by this feature. Deployment acceptance remains
Backend-owned and separate from frontend contract tests.

## Existing contract

Backend references: `docs/event-feeds.md`,
`SengokuDispatcher.Library/Models/Feeds/EventFeedModels.cs`,
`Services/Feeds/EventFeedStore.cs`, `Services/Feeds/EventFeedStore.Delivery.cs`,
and Provider `Controllers/EventFeedsController.cs`.

| Operation | Cooldown behavior |
| --- | --- |
| Admin POST `/api/event-feeds/create` | Optional integer `cooldownHours`, inclusive 0–168; omitted/null defaults to 5 |
| Admin PUT `/api/event-feeds/{id}` | Same range; omitted/null preserves saved policy; existing `expectedVersion` and CSRF required |
| Definition and subscription responses | Return effective `cooldownHours`; zero is meaningful |
| Dispatcher | Uses current feed policy and confirmed-send history; zero skips only the additional cooldown |

Schedule cadence and cooldown are independent. Definition edits retain existing
subscription-version/pending-snapshot behavior. Reconnecting does not reset
confirmed-send history; connection acknowledgements are not event digests. No
new delivery ETA, subscriber-specific override or send-now endpoint is assumed.

## Frontend behavior

- Request and response models carry `cooldownHours`; no client-side coercion of
  zero to the default. Response fields tolerate missing/null values from older
  deployments, displaying unknown rather than fabricating a five-hour policy.
- Admin editor has an optional numeric control, minimum 0, maximum 168, step 1.
  New drafts start at 5. Application validation rejects negatives, fractions,
  nonfinite values and values above 168 before any save request.
- Clearing the input sends null: create uses the default, edit preserves the
  backend's current setting. Loading/editing another field or changing the
  schedule does not reset an existing nondefault policy.
- Conflict review compares the cooldown alongside other fields. Existing draft
  retention, explicit rebase/use-saved choices, account/Admin checks, CSRF,
  read-before-retry recovery and post-save version reload are reused.
- Subscription messaging renders singular/plural hours, zero as no extra cooldown,
  and missing/invalid policy as unavailable. Refresh status uses the latest
  subscription response. Messages retain scheduling/retry caveats and never
  promise a send time.

No subscriber-facing cooldown editor was added: only Admin definition writes
can change the shared feed policy.

## Verification

Unit/HTTP contract tests cover bounds, default/preserve/null/zero semantics,
schedule independence, real control binding, effective response values, conflict
reconciliation, ambiguous saves and refreshed subscription messages. HTTP tests
use synthetic responses and do not prove actual database defaults or dispatch.

The new `npm run test:e2e:feeds` suite owns loopback frontend port 4280 and
intercepts every API request. It exercises Admin creation/editing, validation,
blank preservation, conflict review, subscription refresh and mobile layout. It
starts no Backend/Dispatcher/Junes service and sends no external messages.

Passed December 6, 2026 with Node 26.3.0 and installed Chrome:

- All **202 Angular unit tests**.
- Both **synthetic feed browser tests** (Admin and subscription flows), with
  desktop/390 px screenshots visually reviewed and no mobile overflow.
- `npx tsc -p e2e/tsconfig.json` and the production build.
- Whitespace and local documentation-link checks.

The production build retains the existing BracketRunner player-card stylesheet
warning (3.65 kB against the 2 kB warning budget); this change adds no styles.
Frontend dependencies were restored from the unchanged lockfile. No backend
regression tests, actual database migration, deployed browser integration or real
Discord delivery were run for this change. The earlier documentation/context work
was preserved.

## Backend deployment acceptance

No missing contract was found. Before claiming deployed support, the Backend
owner should verify the existing rollout described in `docs/event-feeds.md`:

1. Confirm the deployed Provider/Dispatcher support `cooldownHours`. Existing
   shared-feed databases need the configurable-cooldown upgrade section of private
   `20261020_shared_event_feeds.sql`, not a replay of the original destructive
   shared-feed setup. This frontend task does not apply SQL or reconfigure workers.
2. Follow the backend-owned coordinated rollout: pause feed workers/definition
   writes for the upgrade, apply the section, deploy compatible Provider/Dispatcher
   and refresh private test fixtures as needed.
3. In an authorized environment, verify Admin create/reload with default 5 and
   explicit 0/168; update a nondefault value; omit/null an update and verify it is
   preserved. Confirm definition and subscription reads both expose the value.
4. Verify 409 preserves the user's draft; account/role loss and invalid CSRF remain
   denied. Confirm actual deployment cookie/CORS behavior separately from the
   synthetic browser suite.
5. Verify Dispatcher honors the effective policy, preserves confirmed-send history
   across reconnection, and continues schedule/provider retry constraints at zero.
   Use an authorized destination and the backend test plan; synthetic UI responses
   do not certify real delivery.

If an environment omits the field, the frontend reports the policy as unavailable.
Resolve deployed contract/migration alignment rather than adding a second frontend
policy or inventing a replacement endpoint.
