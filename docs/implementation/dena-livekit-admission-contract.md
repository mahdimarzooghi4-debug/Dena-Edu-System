# Dena LiveKit admission and revocation qualification

Status: technical acceptance contract / candidate only. No server version, production settings, infrastructure or release approved by this document.

## Evidence at 2026-12-10

- Upstream [v1.14.0 release](https://github.com/livekit/livekit/releases/tag/v1.14.0), published December 10, lists opt-in token revocation (#4344) and security fixes. Candidate tag, not deployed baseline.
- Tagged [config](https://github.com/livekit/livekit/blob/v1.14.0/config-sample.yaml), [auth](https://github.com/livekit/livekit/blob/v1.14.0/pkg/service/auth.go), [room service](https://github.com/livekit/livekit/blob/v1.14.0/pkg/service/roomservice.go), [revocation client](https://github.com/livekit/livekit/blob/v1.14.0/pkg/service/revoketokenclient.go), [room manager](https://github.com/livekit/livekit/blob/v1.14.0/pkg/service/roommanager.go) and [upstream integration test](https://github.com/livekit/livekit/blob/v1.14.0/test/tokenrevocation_test.go) were read at the tag, not inferred from master.
- The existing Dena package pins livekit-server-sdk 2.19.1 and livekit-client 2.23.0. Tagged [SDK RoomServiceClient](https://github.com/livekit/node-sdks/blob/livekit-server-sdk%402.19.1/packages/livekit-server-sdk/src/RoomServiceClient.ts) already forwards optional revokeTokenTs in RemoveParticipant. No dependency upgrade is established as necessary.
- Public [token documentation](https://docs.livekit.io/frontends/reference/tokens-grants/) still describes self-hosting limitations. Version-specific source and actual qualification are required; neither documentation nor a passing mock is evidence of deployment.

## Verified upstream behavior and limitations

1. token_revocation.enabled is false by default; ttl defaults to 11m10s. The server refreshes tokens every five minutes with a ten-minute lifetime. Dena issues one-hour tokens by default; its existing helper accepts longer explicit TTLs up to six hours. Derive and verify retention against the maximum lifetime actually permitted by the admitted issuer paths, refresh, clock tolerance and recovery. Default TTL is insufficient. No numeric production setting chosen here.
2. Default removal applies a one-minute issuance leeway. Explicit revoke_token_ts is a Unix timestamp in seconds, must be within plus/minus 60 seconds of the server clock, and removes that leeway. The tagged auth comparison is strict: tokens at the cutoff are not rejected by that comparison. Require an evidenced clock/cutoff strategy, not an arbitrary timestamp or assumption that Date.now() alone prevents all replay.
3. Revocation is room + participant identity scoped. Tagged auth middleware rejects revoked tokens and returns 503 when checking the configured revocation store fails. Validate this across actual initial and reconnect transports, topology and failure modes. If the feature is disabled, successful removal is not revocation evidence.
4. Tagged RoomService performs removal before writing revocation. With revocation enabled and an explicit timestamp, participant-not-found can still create the revocation and storage failures are surfaced. Do not skip revocation solely because listRooms/listParticipants returns empty. Do not assume missing-room behavior or atomic removal/admission. Permission changes may refresh tokens; do not use them as a substitute for explicit confirmed revocation.
5. Native revocation is not a permanent application authorization denial and does not by itself prove media cutoff. Old unused and refreshed tokens, same-second issuance, concurrent join/end, process restarts and store loss must be tested. DeleteRoom alone is not accepted as revocation proof.
6. room.auto_create:false is a candidate complementary boundary for missing-room recreation. It requires explicit server-controlled room creation, timeout/reconnect lifecycle and race protection; participants must not have roomCreate. It does not protect an existing room. No config activation here.

## Dena invariants

- Dena remains authority for exact call/identity, active membership, paid order, validity, consent and remaining quota. No new grant on ended/cancelled or otherwise ineligible calls. Preserve booked student precedence and existing finance rules.
- Serialize room creation, token issuance and end/revocation against current authoritative state, with a durable recovery boundary if network effects cannot be atomic with database writes. Do not reopen an ended call or silently retry creation from stale state.
- An eligible deployment must enforce admission before media access, not rely on asynchronous joined webhooks. Validate initial signaling, resume/full reconnect and refresh; if native controls cannot prove this, require a server-side admission mechanism with no direct bypass or keep release blocked. Do not assert a proxy alone suffices.
- Stop authorization and cut off active media on end or invalid eligibility; targeted removal for unauthorized identity in otherwise valid room. Revocation must cover issued/unused and refreshed tokens, not only currently listed participants. Never store raw participant JWTs or expose server keys to browser. Confirm action outcome and retry/reconcile failures without changing prior financial evidence.
- Retain reactive webhook defense; delivery loss, duplicate/out-of-order usage and historical reconciliation are separate open issues. No new quota/consent policy or ledger correction.

## Acceptance matrix (all pending on actual pinned environment)

| Case | Required evidence |
| --- | --- |
| Artifact and config | Exact server image digest, SDK lock, reviewed config digest; feature enabled, effective retention exceeds admitted token lifetimes, synchronized clocks, private authenticated store/API |
| Positive flow | Both authorized parties on separate devices; audio/video; permitted reconnect and refresh; no new publication capability |
| End and cancel | Previously issued unused and refreshed tokens denied; missing room cannot be recreated; current media stops; simultaneous issue/join/end cannot bypass |
| Revoked membership | Student and institute suspended after issuance; exact identity denied while valid other participants unaffected |
| Order validity and consent | Unpaid/expired/consent-invalid or exhausted quota denies new admission; established connection recovery/cutoff independently evidenced |
| Cutoff and retention | Before/equal/after cutoff; same-second token; clock drift; default vs explicit timestamp; expiry of revocation record; maximum admitted lifetime |
| Missing participant and room | Explicit revocation for disconnected identity; missing room; retries with correct current authorization; no false success when feature disabled |
| Availability and topology | Revocation store failure/restart/loss, node change if deployed, control-plane outage; fail closed or release blocked, no direct bypass |
| Accounting | Repeated and reordered events cannot double debit; no fabricated usage or automatic historical adjustment |
| Network and recovery | TLS, UDP, TURN, abrupt disconnect, lost webhook, media control failure; durable recovery evidence |

## Work order

1. Qualify candidate image and actual configuration in an isolated authorized environment; record version/digest and test evidence.
2. Design and review explicit creation/issuance/revocation recovery contracts against the observed server behavior. If necessary add supported pre-admission control; do not invent a successful server guarantee.
3. Implement and test backend with pinned SDK and real media acceptance; keep existing mock tests as regressions, not acceptance substitutes.
4. Stage and release only after explicit owner authorization and the existing gates.

No infrastructure, credentials, production retention, clock tolerance policy or timeout values invented. No config change or deployment. The existing reactive code is not strict admission protection.
