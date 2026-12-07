# Twitch/YouTube data-add requests — Backend handoff

December 6, 2026. Frontend requirement clarification; no Backend or Junes changes.

## Confirmed product requirement

Only an administrator can add or manage VIP sources. Other users must fill out a
separate data-add request form for their Twitch or YouTube channels to be considered
for addition. An administrator reviews the request before adding a source. A request
is not a VIP registry entry, an automatic approval, or evidence of eligible content.

The existing `/admin/vip-sources` editor remains exclusively for administrators.
Do not expose its management fields or PUT endpoint as a regular-user application
form. The public Watch Guide's fixed game-channel lineup is also separate from
requests to add a broadcaster as a content source.

## Verified existing contract and missing behavior

Rechecked December 6 against frontend `3471501`, Backend `4002d572` and Junes
`738b743`. The VIP editor is committed. Unrelated sibling working-tree changes
were preserved; the implemented Provider VIP contract is unchanged. This is a
source/handoff review, not a new deployed submission or registry test:

- Frontend navigation is Admin-only; direct anonymous/member access displays no
  editor and makes no VIP registry calls. Component and synthetic browser tests
  already cover those denials and revoked access. No data-add request route,
  form or service exists in the reviewed frontend.
- Provider `SengokuProvider.API/Controllers/VipSourcesController.cs` requires the
  server-derived Admin role and JunesVipAdmin policy. Its GET lists definitions;
  its CSRF-protected PUT creates/replaces/disables full versioned definitions.
  `SengokuProvider.Library/Services/Broadcasts/VipAdminService.cs` independently
  requires an authenticated administrator before forwarding. Neither is intake
  for ordinary users. See Backend `docs/vip-admin-integration.md`.
- Junes `src/Junes.Api/ApiHost.cs` exposes public channels, editions and live reads.
  `src/Junes.Api/VipEndpoints.cs` exposes internal service-authenticated registry
  GET/PUT. `src/Junes.Application/VipServices.cs` has list/save operations, with no
  request queue, request status or administrative review contract.
- Junes `docs/vip-source-review.md` describes operator research and an explicit
  admin save. The architecture's reference to submissions is design prose, not
  an implemented endpoint or DTO.

A working user form needs durable request submission and an admin review/read
workflow. The frontend cannot implement that by calling the existing admin PUT,
storing a request only in the browser, or showing a false successful submission.
No submission form, invented endpoint or new runtime DTO was added in this change.

## Proposed capabilities for Backend to define

These are acceptance proposals, not existing API names or payloads. Backend owns
the exact routes, DTOs, persistence and coordination with Junes.

1. Accept a channel-add request using the existing account session and CSRF
   boundary, deriving the submitter from the session. The user supplies a Twitch
   or YouTube channel reference and relevant game/context details. Publish accepted
   reference formats, field bounds and validation errors for frontend use. Do not
   collect provider passwords, tokens, VIP enabled state or source edit versions.
2. Return a durable request identity and status. Publish duplicate-submission and
   uncertain-response recovery behavior so the frontend does not replay writes
   blindly or claim that an unconfirmed request was received.
3. Provide Admin-only request listing/detail and explicit review decisions. Define
   how an accepted request links to the versioned source created by the admin,
   including recovery if one operation succeeds and another fails. Repeated or
   concurrent review must not create duplicate sources or overwrite another edit.
4. Define what request status/detail the submitter can read and what review feedback
   is public to them. Keep unrelated users' request details inaccessible. Rejection
   must not create or enable a VIP source.
5. Preserve all existing Admin/session/CSRF restrictions on direct source writes.
   Sending an ordinary data-add request must leave the VIP registry unchanged.

Submitting or accepting a request must not mark a stream live or approve every
broadcast. Junes' fresh provider/game/content eligibility checks remain separate.
Channel ownership verification is not established by this request form; any such
requirement needs its own approved workflow.

## Frontend follow-through after the contract is published

Add the user-facing data-add form and Admin request-review interface using
`UserService`, the existing session/CSRF helpers and validated return destinations.
Show “request submitted” only after durable server confirmation, distinguish pending
review from a channel being added, and preserve entered data on recoverable errors.
Keep the current VIP editor restricted to administrators.

Acceptance should cover ordinary-user submission without a registry mutation,
session expiry, CSRF rejection, duplicate/uncertain submissions, request visibility,
explicit admin acceptance/rejection and concurrent review. Test real persistence
and Provider-to-Junes connectivity separately from synthetic frontend contracts.

This handoff is saved locally for the Backend owner; no external message, backend
service invocation, deployment or live submission was performed.

## Relationship to completing Watch Guide

The [Watch Guide integration handoff](watch-guide-integration-handoff.md) separates
public Junes playback/schedule requirements from this account-owned workflow.
No new Provider proxy is required to read the existing public channels, editions
or eligible-live endpoints. This request/review capability is still needed to
fulfill the ordinary-user channel-add requirement; it does not block an initial
read-only guide backed by administrator-curated sources.

Backend should publish the approved request/review contract and sanitized success,
duplicate, validation, conflict and uncertain-response examples before frontend
implementation. Define whether approval only records a decision or also coordinates
an explicit admin source creation, and document recovery between those operations.
Keep a newly created source disabled until separately reviewed for activation.
Existing VIP registry write/CSRF acceptance and Junes broadcast eligibility remain
separate checks; authenticated registry GET evidence does not establish either.
