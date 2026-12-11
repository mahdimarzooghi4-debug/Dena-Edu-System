# Integrated release reconciliation checkpoint — 2026-12-09

## Verified repository baseline

PR #103 remains Draft/Open on integration/dena-unified. Reviewed head `989b484511496c375b08ffd60b20a3392122ba4a`; direct main `9cfe1b095484440fabd2ebb7268bf78f612c2656`. GitHub comparison returned ahead 167, behind 0. Current PR base is the head of #55 (`1cecf1e3ae992b9b855beff1cc0fe35263e5531e`), not main. The eventual main-targeted comparison/review must be explicitly verified before merge. No base change, closure, merge or deployment in this checkpoint.

All ten source PRs #43, #44, #45, #46, #51, #52, #53, #54, #55 and #56 are Draft/Open with heads and bases unchanged from dena-unified-cross-branch-inventory.md. Compared sixteen unique complete, non-truncated Git trees including main and integrated head. Full main delta by path/blob/mode: 389 paths, 229 additions, 160 modifications, no deletions. The compare endpoint's 300-file response is not a complete file inventory.

| Source | Changed | Exact | Base retained | Diverged | Source-present / target-absent |
|---|---:|---:|---:|---:|---:|
| #43 | 10 | 9 | 0 | 1 | 0 |
| #44 | 176 | 7 | 70 | 99 | 61 |
| #45 | 207 | 136 | 0 | 71 | 0 |
| #46 | 25 | 23 | 0 | 2 | 0 |
| #51 | 5 | 3 | 0 | 2 | 0 |
| #52 | 2 | 0 | 0 | 2 | 0 |
| #53 | 6 | 6 | 0 | 0 | 0 |
| #54 | 10 | 5 | 0 | 5 | 0 |
| #55 | 25 | 23 | 0 | 2 | 0 |
| #56 | 4 | 2 | 0 | 2 | 0 |

Counts use each PR's own base and overlap; do not sum as unique changes or interpret a different blob as a failed or completed semantic reconciliation.

### #44 retained-path triage

All 70 current base-retained paths match a disposition in the earlier inventory: 4 rebased migrations/snapshots, 5 APK owner-decision paths, 10 visual assets, 5 PWA-boundary paths, 4 unsupported preview create/edit/opportunity routes, 5 existing scoped alternatives, 31 safe elite-club alternatives, and 6 review-required paths. These categories are not final acceptance. The 61 target-absent paths include deliberately excluded alternatives and require reasoned dispositions, not blind copying.

Review of the six residual paths:
- `src/components/services/consent-status-refresh.tsx`: source refresh component; current authorized consent page already provides a direct same-page reload and redirects after a real state change. Student cannot confirm consent. Functional alternative present.
- `src/components/student/phone-change-wizard.tsx`: source multistep UX; current verified-phone-gated page uses the existing real request/verify OTP form, with error handling and server refresh. Functional alternative present; wizard visual parity not accepted.
- `src/components/student/problem-solving-request-form.tsx`: current and source POST the same scoped request payload and refresh on success. Source has additional explanatory/placeholder copy and a different validation presentation. Preserve real request versus scheduled-session distinction; visual/copy review remains.
- `src/app/student/services/orders/loading.tsx` and `error.tsx`: source dedicated skeleton/retry boundaries absent in target. Review with authenticated and unauthorized HTTP status regression before restoring any streaming boundary. Do not silently substitute a successful response for a denied request.
- `src/components/services/livekit-call-room.tsx`: source has additional camera preview, participant/connection feedback, mobile media containers and audio handling. Current uses actual room token, connection events, track attachment, microphone/camera and end-call API. Not equivalent at UX/lifecycle level. Review resource cleanup and late async completion, and verify real media infrastructure before accepting this divergence; do not copy source wholesale.

Remaining divergent server/API paths in #44 require semantic review of access, assessment, course, messaging, services and migration/workflow differences. Prior security fixes must not regress.

## Exact-head CI evidence

Runs [48348448274](https://github.com/mahdimarzooghi4-debug/Dena-Edu-System/actions/runs/48348448274) and [48348448014](https://github.com/mahdimarzooghi4-debug/Dena-Edu-System/actions/runs/48348448014), associated with reviewed head, completed SUCCESS. Read all five job conclusions and logs.

| Gate | Result |
|---|---|
| Foundation | 4 journal tests, TypeScript, lint, 286 Vitest tests across 62 files, build, 63 Chromium tests passed |
| PostgreSQL / Auth | 14 tests passed |
| PostgreSQL / Course | 31 tests passed |
| PostgreSQL / Operations | 38 tests passed; PostgreSQL 16 custom archive backup/restore and sentinel recovery verified |
| Android debug | JVM and APK builds successful; emulator launch API 28 and API 35 successful; screenshot/artifact steps successful |

146 total browser test executions across the four suites. No count inferred for Android JVM tests. All seventeen database spec files are assigned to existing auth/course/operations scripts; remaining public/demo/access specs run through foundation. Migration generation/no-drift checks and disposable PostgreSQL migrations passed in all three DB shards. Integration application role was verified non-superuser.

## Acceptance gaps and next gate

CI is meaningful repository-level regression evidence, not proof of final visual or real external integration acceptance. SMS and MP4 origin use CI-local mocks; LiveKit room control is disabled in this CI and uses a non-real WSS endpoint. Android emulator smoke is not real-device acceptance. Figma Starter call limit remains unresolved; direct comparison inventory is in dena-canonical-figma-frame-inventory.md. Do not mark visual acceptance complete.

Next: finish semantic Code Review (prioritize remaining LiveKit client lifecycle, residual #44 API/server divergences, PWA/download boundaries and dedicated loading/error UX), record review findings and resolve demonstrated defects, rerun exact-head CI after each correction. Verify final full main comparison, required visual acceptance or explicit owner decision on remaining scope, and explicit release/merge authorization. Only then consider moving the PR base to main and final merge; source PRs must not be blindly merged or closed. No Stage/Production deployment approved.

This checkpoint changes documentation only; the new commit requires its own CI evidence.

## LiveKit client lifecycle review — follow-up

Identified a real late-completion defect: an unmounted call component could continue token parsing, room connection and device enablement after cleanup, and a disconnected older room could update newer UI state. Introduced a per-join cancellation lifetime with an abortable token request, disposal before and after stale async work, identity-guarded room events and device operations, and local track detachment/stopping during cleanup. Disabled consent checkbox during a join and detach prior local video elements before reattaching; muted video is not attached. End request retains existing server semantics and guards late response UI updates. Unit tests cover pending token, connect/mic/camera completion, stale rejection and late room assignment. No financial, token TTL, server quota, recording, or authorization change. Actual SDK/device/network behavior, additional source preview UX and 503 end-retry behavior still require separate review/real infrastructure evidence. No claim of full LiveKit acceptance.


## End-call review — role and recovery

At head `dadb26f4051a76a8458b7b3670cc87040585becf`, all five jobs passed (runs 48355834501 and 48355834665). Complete non-truncated main/head trees contain 232 added and 161 changed paths, no removed paths; main is an ancestor (169 ahead, zero behind). The PR still targets #55, not main.

The shared room was posting to the student-only end API from the institute panel; the retry UI also disappeared on disconnection. The correction passes explicit viewer role from each panel, uses its existing scoped endpoint, cancels and stops local media on confirmed end intent, keeps a pending end action available after local disconnect while mounted, prohibits rejoin in that state, and accepts only a matching ended-call acknowledgement. A generic 503 is not a confirmed DB transition. Added contract tests for route and acknowledgement classification. No server, financial, token or consent policy change. Exact new-head CI required. Browser/device validation, recovery after page reload, institute management's separate end action, previously issued token replay against real LiveKit, Figma acceptance and residual semantic branch review remain open; no merge or deployment.


## End-call review — reload and institute single action

Head `d67619146db0d64b04f388f593cf071d3e80d098`: Foundation 48359533259 and Android 48359533292 completed SUCCESS. Initial Android API 35 SDK system image ZIP extraction failure was repaired by rerunning the failed job without code changes.

Both authorized order lists now expose a manual end action for started calls without needing to join media, and a recovery-only action for already-ended calls after reload. The institute's separate end button is replaced by the shared explicit-confirmation flow. Status-keyed remounts clean up prior room attempts. The recovery-only view never joins a room or requests media; the existing role-scoped idempotent API is used, and a successful matching acknowledgement is required. No browser storage, new endpoint, new financial/consent rule or automatic retry. An ended database record alone is not proof of room closure. Extended the existing PostgreSQL/Chromium scenario for a simulated gateway 503, reload before commit, real end API, reload after commit and duplicate recovery. CI uses disabled room control; this does not prove remote room closure.

Security review: token endpoint checks same origin, identity, started state, paid order, guardian consent, validity, quota and scoped active membership. New token requests after end are denied. Existing signed tokens are still valid for their TTL and the webhook closes rooms reactively on late join; this is not proof of pre-join revocation on self-hosted LiveKit. Real infrastructure verification and a deliberate revocation/control design remain open; no TTL or grant changes in this slice. Remaining #44 semantic review and Figma/real-device acceptance are not complete. No merge or deployment.


## Token permission review and PR #44 API reconciliation

Head `f615eea8f7dbecfc2e925a10e214bec1d21806c3` completed Foundation 48561366615 and Android 48561366562 SUCCESS. Reviewed the five divergent API files against #44 head `3a1d379ee82518b814a3d1c43e4af973a464dd6a`: institute exams and service-call transition differences are formatting only; question-bank DELETE retains target same-origin/identity/role/UUID checks and explicit 409 for referenced questions; service-order attachments retains target tenant/scanner disclosure guard; service-order messages retains bounded request reading and 409 idempotency conflict handling. Do not copy older source over these target routes. Server implementations and remaining paths still require separate review.

Token defect: the existing grant did not limit track sources and allowed room data publishing even though the call UI exposes only audio/video and application messages use separate authorized HTTP endpoints. New grants allow CAMERA and MICROPHONE only, explicitly deny room data publishing, and preserve room scope, subscription, TTL, and authorization checks. Unit and PostgreSQL API tests inspect the actual signed JWT source claims for both roles. Source labels are not attestation of physical media origin. No quota, billing, consent, TTL or deployment change.

Official LiveKit documentation (https://docs.livekit.io/frontends/reference/tokens-grants/) confirms that native token revocation is Cloud-only; self-hosted removal does not invalidate existing tokens. The existing late-join webhook is reactive and can fail or arrive late. Strict prevention of stale-token admission remains a release blocker requiring an explicit self-hosted admission design and real pinned-server tests; do not claim revocation or migrate to Cloud. No merge or deployment. New exact-head CI required.


## Backend semantic review — calls, exams, question bank and orders

Head `8952fe8c0cfec2dd746a9cab5d98368d69e037a0`: Foundation 48563200532 and Android 48563200476 SUCCESS. Compared five backend files against #44 head `3a1d379ee82518b814a3d1c43e4af973a464dd6a`. Preserve question-bank literal search, referenced-question deletion protection and exam-row serialization; preserve message order locks, 20/minute limit and payload-bound retry; preserve student-order active membership rechecks and existing provider-contract eligibility. Exam management has a material report-policy difference: #44 masks individual scores for institute viewers and includes question snapshots, creator metadata and additional aggregates; integrated head exposes individual scores to the scoped institute and omits those additional fields. This is not a formatting-only discrepancy; do not silently select a privacy policy or restore answer keys. Resolve against approved product contract before final acceptance. The source also projects shared file counts and no-show eligibility; review their consumers separately rather than overwrite existing read model.

Call mutation finding: the initial institute-ID lookup was not locked, and only no-show rechecked the exact membership under a shared lock after the order lock. Extended the exact scoped active membership recheck to schedule, start/end/cancel/no-show and follow-up; student ending also rechecks active membership with a shared lock after the order lock. Authorization is held through the database mutation and retries. Existing business states, financial rules, room control and audit semantics are unchanged. Expanded existing PostgreSQL API regression for suspended exact membership with active alternative institute, and suspended student with active institute membership. This tests access denial, not a deterministic concurrent suspension schedule; live media revocation, report privacy reconciliation and remaining #44 paths remain open. No merge or deployment. New exact-head CI required.


## Backend semantic review — course supervision and assessment policy

Head `e89fdbc9fc45bf7269e603f7ba41d6244dd60476`: Foundation 48565074072 and Android 48565073574 SUCCESS. Reviewed six additional divergent backend paths against #44: institute access-directory, students, course-detail; student course-conversation, problem-solving, progress-overview. Preserve active actor-scoped membership directory and pagination; enrollment-specific read model and cancelled-enrollment metadata-only boundary; approved-supervision-only enrollment counts; conversation entitlement/member rechecks and stable ordering; problem-solving entitlement/supporter rechecks; Tehran weekly progress date bounds. Student enrollment activity projection differs from source; review its exact authorized fields separately against the learning privacy contract, not as parity approval.

Read `docs/implementation/learning-assessment-v1.md`, `docs/implementation/final-product-completion-plan.md`, `docs/access-contracts.md`, `docs/implementation/dena-provider-institute-learning-workspace-v1.md`, and `docs/implementation/student-growth-trend-v1.md`. These distinguish course learning assessments (attempt data private to student) from independent institute-planned and Dena-coordinated exams (separate reports and ownership). The approved material inspected does not explicitly settle individual score visibility for institute-planned exams. Do not copy #44 report fields or infer blanket permission; report privacy, question snapshots and export require an explicit product decision. Enrollment profile currently selects submitted course assessment activity metadata; this is a separate privacy discrepancy to review against any later explicit authorization, not evidence that individual scores may be exposed.

Course detail defect: the service trusted session-derived candidate institute IDs without rechecking the actor in its repeatable-read database snapshot. Require exact active institute membership in that snapshot, pass the authenticated actor from the overview API, course page and assessment page, preserve existing metadata and approved-only enrollment-count boundary. Extended PostgreSQL regression with valid actor, wrong actor with stale scope, and suspended actor with stale scope. This is snapshot authorization, not real-time revocation after a response is sent. No financial, learning or exam policy change. Exact new-head CI required; no merge or deployment.


### Exact-head CI correction

Head `f907df4f119d63543f8b24a11151a2e517eb05f5`: Android 48568994719 SUCCESS; Foundation 48568994702 failed in TypeScript checking and all three database-backed builds. The logs identified three remaining two-argument calls to getInstituteCourseDetail: institute sessions, institute students, and independent educator affiliation regression. Updated only those call sites to provide the authenticated actor (the existing fixture's instituteA actor in the test). No optional bypass, scope weakening, test removal or feature work. New exact-head CI required.


## Course-team mutation review

Head `2188d9da464c9bd3743bc2c445f76ca62dfc07c5`: Foundation 48570582578 and Android 48570582699 SUCCESS. Compared #44 course-team and dashboard alternatives and reviewed enrollment privacy. Team mutation scope was queried outside the write transaction, and simultaneous new assignments could race before the unique insert. Keep existing product contract (responsible institute, course-local roles, no global role grant); use one transaction with a course NO KEY UPDATE lock then exact active membership SHARE lock for assignment, deactivation and supporter request policy. Reads use one repeatable-read snapshot and exact institute assignment scope. Refuse mismatched historical assignment owner rather than reactivate it across tenants. Regression covers concurrent identical HTTP requests (201 + 200, one row), suspended actor at service boundary and unchanged assignment after denied mutations. No new endpoint or business rule.

Dashboard still trusts caller-provided scopes and reads aggregates in separate statements; review its actor-bound snapshot and approved-only enrollment-count boundary next. Course-assessment attempt activity in institute enrollment dossiers and individual independent-exam score visibility remain privacy review items; do not infer permission. PWA/download and real LiveKit stale-token acceptance remain outstanding. New exact-head CI required; no merge or deployment.


## Institute dashboard authorization and count boundary

Head `d0ecf1da09db1ba29a6d86248333469050ef2e5f`: Foundation 48573299504 and Android 48573299530 SUCCESS. Dashboard previously accepted session-derived candidate institute IDs without an actor-bound database check and performed separate read statements outside one snapshot. It also read enrollment counts for courses with requested or revoked supervision. Require exact active membership in a repeatable-read read-only transaction and keep count queries in the same snapshot. Read enrollment counts only for approved supervision; represent unavailable counts as null, not zero. Home aggregate explicitly covers approved supervision only; home/course list render unavailable counts separately. Updated home, course list, learning workspace and known direct regression callers. Added revoked scope, wrong actor, suspended actor and approved real enrollment count assertions. This is snapshot authorization, not recall of a response already delivered. No new business or learning privacy policy. Remaining enrollment activity privacy, independent exam score policy, PWA/download and real LiveKit acceptance are not closed by this change. New exact-head CI required; no merge or deployment.


## Course learning assessment attempt privacy

Head `cf6c23715d0e00d2bd1960e14f67c949e811d009`: Foundation 48576968062 and Android 48576968044 SUCCESS. The existing `docs/implementation/learning-assessment-v1.md` contract explicitly hides student course-learning attempt data from institutes, providers, organizations and benefactors. The enrollment dossier nevertheless selected submitted attempt IDs, titles and timestamps and displayed them in two institute views. No later explicit exception was found in the reviewed product/implementation contracts. Removed the attempt query entirely from the institute enrollment projection, removed the assessment activity rendering in both consumers, and retained existing video self-report metadata, administrative enrollment scope and educational team list. No data deleted from student-owned assessment storage. The existing real PostgreSQL submission scenario now asserts that the stored submitted attempt remains student-visible but its ID/title and submission activity are absent from the institute service projection and both HTTP pages. Independent planned/coordinated exam report policy remains unresolved and is not changed. The wider video self-report sharing policy is not newly approved by this fix. Exact new-head CI required; no merge or deployment.


## PWA and Android download boundary review

Head `395afeca3ab4bc873fd0623af6dc927704a0fee2`: Foundation 48580245730 and Android 48580245814 SUCCESS. Reviewed public showcase registration, worker scopes, operational and synthetic manifests, both student workers, APK route and checksum contract, download tests and #44 registration difference. Keep showcase registration distinct; no operational service-worker registration added. Previous public offline cache was populated by a fetched response and old student shell cache cleanup depended on visiting showcase. Embedded the fixed offline HTML in the public worker, eliminated its Cache Storage writes, use no-store for intercepted navigations, return explicit 503/no-store on network failure, clean only known Dena cache namespaces on activation. Legacy student worker also cleans its old shell cache and bypasses HTTP cache for navigation. Chromium regression seeds stale owned caches and unrelated cache, checks preservation/isolation and offline response. No claim of global browser cache erasure or real-device acceptance. Existing APK endpoint checks pinned size/hash; raw public static path remains an explicitly documented policy difference with #44 private-assets/gated distribution. No binary, version, signing, release flag, manifest identity, or distribution policy changed. Exact new-head CI required; no merge or deployment.


## LiveKit terminal settlement

Head `6ef774dbcf8ec4875b3cfd85114644e398e476de`: Foundation 48582390341 and Android 48582390337 SUCCESS. Presence settlement previously keyed consumption by delivery event ID alone. A second room_finished with a distinct ID could debit the same appointment again. Under existing order/call transaction locks, preserve original event replay checks and ignore additional terminal events after a recorded finish (including zero overlap). Reject first presence finish if a prior verified-usage consume exists; the other usage writer already rejects a second consume. PostgreSQL regression covers both positive-consume writer directions and concurrent additional terminal events, preserving the existing 21-second session and 38-second order balance assertions. No historical ledger correction, pricing, rounding, quota threshold, TTL, or deployment change. Out-of-order presence reconciliation, earlier duplicate rows, zero-overlap legacy adapter behavior, strict stale-token admission and invalid membership/consent joins remain separate unresolved review items. No merge or deployment. New exact-head CI required.


## LiveKit reactive denied-join handling

Head `a955c8614e16fd5d40902b4d82359affa6779ea8`: Foundation 48585428305 and Android 48585428326 SUCCESS. Verified known-call joins previously threw before room control when order or consent was invalid or membership suspended. Validate persisted event-ID binding first; request room shutdown for known ineligible calls and targeted participant removal for unauthorized users in eligible started calls. Current membership is rechecked even for accepted join replay; booked student never falls back to institute role. Preserve historical ended-call accounting boundary and existing quota/settlement logic. Rejected joins do not enter billable presence. Unknown calls remain rejected. SDK tests cover removal, absence and failure propagation; DB regression covers scheduled, suspended and unrelated joins. Media control remains disabled in DB CI; real removal/retry/reconnect, validity/consent lifecycle and missing webhook recovery need real-server acceptance. No pre-admission revocation or financial correction claimed. No merge/deploy. Exact new-head CI required.


## LiveKit version-specific admission contract

Head `8f846319169d9efc49365aeb29283432d9fd5396`: Foundation 48587390392 and Android 48587390309 SUCCESS. Reviewed upstream v1.14.0 release and tagged config/auth/roomservice/revocation code plus pinned node SDK 2.19.1. Registered `docs/implementation/dena-livekit-admission-contract.md` as technical qualification contract, not deployment approval. Native revocation is opt-in; explicit Unix-second cutoff, equality boundary, short default retention, refresh, absent participant, disabled-store and removal-before-revocation race are material. Existing code checks presence before removal and does not send cutoff; room deletion alone is not evidence of revocation. No runtime/config/package changes. Candidate version requires actual image digest, environment and real acceptance; no merge/deployment. Exact new-head CI required.


## Late presence evidence and finalized usage consistency

Head `bde50f0691a5d3a2fee59b40a2860f7414437205`: Foundation 48590053181 and Android 48590052892 SUCCESS. Reviewed presence writer and verified-usage adapter. Authenticated eligible historical presence arriving after room_finished previously recomputed connectedSeconds without updating the settled ledger, creating inconsistent views. Under existing order/call locks, preserve accepted late evidence in the media event table but freeze the finalized projection and ledger after a terminal event or prior consume. Keep duplicate binding and denied-join handling. The verified-usage adapter now rejects a new positive settlement after a presence finish even when zero overlap produced no consume row. Regression: late historical leave that would reconstruct 10 seconds after a 21-second settlement, persisted evidence, replay, unchanged call/ledger and 38-second order balance; zero-overlap terminal and alternate writer denial. No automatic financial adjustments, new billing policy or claim of complete out-of-order reconciliation. Missing join before leave, ambiguous same-second ordering, incomplete evidence, pre-existing discrepancies and durable reconciliation/recovery workflow remain open. No merge/deploy. Exact new-head CI required.


## Read-only call usage reconciliation

Head `210f8bfbc30e88205546648df9165ac466fc4c19`: Foundation 48591554056 and Android 48591554104 SUCCESS after retrying only failed jobs (Chromium Ubuntu font package availability and Maven Central HTTP 429; no code change). Added actor-bound active-admin read-only repeatable-read reconciliation in existing admin service accounting, scoped to a selected order and a 20-call cursor page. Inspect one selected call with bounded 5000-event evidence and at most two consume rows; no raw identity or event IDs returned. Compare recorded projection, evidence reconstruction and unique order-matching ledger; distinguish absent evidence from zero, flag same-second conflict, multiple terminals, ledger scope, state and value mismatch; no financial mutations. Added DB/browser regression using historical 21 vs 10 seconds, zero overlap, legacy no terminal evidence, scope, suspended admin and unchanged ledger. Correct prior risk characterization: schema and migration 0052 already enforce unique positive consume per session; previous app-level fix prevents repeated settlement attempts and projection inconsistencies, not proof of actual historical double debits. No evidence of actual production duplicates. Technical read limits are not business policy. Report does not prove complete delivery, reconcile missing evidence, authorize corrections or accept LiveKit for release. No merge/deploy. Exact new-head CI required.


## LiveKit missing-event operational diagnostics

Head `1b486d4477f846dc345f3894d3a4362fdeb87b7f`: Foundation 48595316046 and Android 48595315760 SUCCESS. Existing quota sweep skipped every room without recorded active overlap and excluded unpaid orders. Apply existing paid/validity/consent/quota checks to started calls even if joined evidence is missing; elapsed overlap remains conditional on recorded active overlap, no inferred time or financial writes. Count successful room deletion only, not already absent rooms. Admin reconciliation now offers an explicit non-prefetched, exact selected-call room observation after authorized read-only DB snapshot; return present/absent/unavailable and observation timestamp only, no raw media identities, no automatic lifecycle or ledger changes. Room absence is not terminal evidence, and snapshot/remote observation are not atomic. Unit tests cover zero quota, invalid eligibility, absent evidence, observation failure and no mutation; DB/browser test covers disabled media control and authorization. Existing sweep limit, scheduling and webhook recovery limitations remain; no synthetic event or financial correction, no guarantee of recovering lost provider events, no server qualification or deployment. Exact new-head CI required.


## LiveKit quota worker traversal and partial failures

Head `4e39f09d056b1f4b5623ffb6bf921840b74df2fb`: Foundation 48597228931 and Android 48597228924 SUCCESS. Fixed first-page starvation and single-room failure abort: authenticated internal sweep accepts a validated UUID cursor, reads limit+1 started call IDs, advances across bounded pages, wraps at end; a per-call read/control failure is counted separately and cannot abort later calls. Worker consumes validated progress even for a partial 503, logs failures, retries on the next traversal, retains cursor on whole-page failure/invalid response, rejects redirects. Each decision re-reads current started call/order/presence/balance under a read-only repeatable-read snapshot. No network I/O inside transaction; not atomic with remote delete, no new billing or fabricated events. Unit regressions cover partial failure, cursor, wrap and absent rooms. Cursor is process-local, not durable, and per-page latency/scale, multiple replicas, failed-page timeout, changing population and strict admission remain real-environment acceptance concerns. No merge/deploy. Exact new-head CI required.


## Independent exam report snapshot and search review

Head `aecd657be815ddbbaa972bd324c8bac834690589`: Foundation 48599389304 and Android 48599388780 SUCCESS. LiveKit repository corrections green; strict pre-admission, lost-event recovery, actual server/digest qualification, workload/multi-replica/deadline coverage and two-device acceptance remain unresolved external/technical gates. No claim of LiveKit release acceptance. Returned to #44 semantic exam report review. HTML and CSV share getExamReport; authorization and report queries previously ran in separate snapshots, and student-name ILIKE interpreted user search as wildcard patterns. Read authorized scope, exam, counts, summary and attempt page in one read-only repeatable-read transaction; require verified institute role, validate identifiers and page size, use literal case-insensitive search consistent with the existing question bank. Added direct and HTTP regression for role boundaries, suspended membership, literal percent, unfiltered summary, CSV cache and existing admin/independent-exam split. Do not decide disputed #44 per-attempt score visibility or post-supervision-revocation historical report entitlement; these require explicit product contract. No changes to grade calculation, score fields, question keys, exam lifecycle, or deployment. Exact new-head CI required.


## Final integration closeout — refreshed baseline and audit review

Head `db5df311b39bc12e24ecb8eee6c088567d6f5101`: Foundation 48602244461 and Android 48602244763 SUCCESS. Current main independently verified `9cfe1b095484440fabd2ebb7268bf78f612c2656`; integrated head 187 ahead, zero behind, merge base equals main. Full non-truncated tree delta: 237 additions, 171 modifications, zero removals (408 paths), before this commit. #44 recorded source/base tree comparison: 176 changed, 7 exact, 68 base-retained, 101 diverged, 61 source-present/target-absent. These are blob differences, not counts of missing features. Remaining source backend audit difference: target adds action filtering, preserved. Source SQL 0058 communications and 0059 no-show are byte-identical to integrated 0069/0070; journal contains 69 entries and retains additional #45 migrations. No migration edits. Fixed audit keyset losing PostgreSQL microseconds by preserving exact timestamp in opaque cursor and comparing with timestamptz; legacy millisecond cursor still parses. Both admin audit page/API pass trusted actor; reader checks active admin in same repeatable-read snapshot. Regression uses 51 events at identical microsecond timestamp and suspended/non-admin reads. No audit mutations except test fixtures.

### Bounded closeout packages (proposed work plan, not completion percentages)

1. Repository closeout: finalize source dispositions (especially residual #44 UI/UX and #45/stacked changes), inspect combined workflow/migrations and remaining high-risk differences, document exclusions, run exact-head CI and final main comparison. Do not indefinitely extend scope with speculative features.
2. Owner policy resolution: independent-exam individual score visibility and historical report entitlement, public APK distribution versus gated alternative, any unsupported preview flows. Preserve current contract until explicitly decided; do not mark as accepted.
3. Visual acceptance: canonical Figma route/state inventory, actual desktop/mobile render comparison (290 top-level containers are not 290 unique screens; 68 initial route candidates are not accepted screens); Figma access/call limit and real Android devices required.
4. Integrated external qualification: real SMS, private video origin and LiveKit pinned server, pre-admission/revocation, lost-event recovery, quota/deadline and multi-replica behavior, two-device media tests; real payment/settlement provider only where approved and configured. No fictitious credentials or production evidence. Remaining real integrations may require code after qualification.
5. Release: explicit owner approval, final main-targeted review and controlled merge, Stage/QA, release approval, Production verification and monitoring. PR #103 remains Draft/Open on existing base; no merge or deployment. No numerical product completion or duration claimed without verified acceptance inventory.


## Audit caller compile regression — fix only

Head `6e910c2449695e1776b7c7886563cbff2b363515`: Android 48604667127 SUCCESS; Foundation 48604667278 failed typecheck/build in four jobs. The admin overview was missed when changing the audit reader signature; propagate authenticated actor through the two overview entry points and explicitly deny a null audit result rather than returning an unscoped overview or empty audit list. Preserve existing overview metrics and audit reader authorization; no unrelated feature or policy change. Exact new-head CI required.


## Student dashboard Figma alignment — implementation package

Prior exact HEAD `6256ea362f195a3026a99c659eaa079523e63f4d` had both Foundation and Android workflows successful. Figma read access restored; high-fidelity context and screenshot retrieved for node 280:50 (1440 × 1517). Reworked student home hierarchy to match reference: greeting, AI tutor, featured currently entitled course, next available exam, three course cards, assessment/growth split, elite-club card. Dynamic values only; no Figma mock metrics/names copied. Preserved privacy shortcut and self-reported-progress caveat. Reordered desktop nav to match Figma. Added database-backed HTML assertions and 375 px browser overflow check. This is an implementation alignment, not visual acceptance: no runtime screenshot pixel comparison has been recorded. PR #103 remains Draft/Open; no merge or deployment. Exact new-head CI required.


### Regression correction — existing empty-course contract

The first CI after the student-home layout change reported one database-backed browser assertion in `student-private-media-db.spec.ts`: the pre-enrollment empty state must retain the existing phrase `فعلاً دورهٔ قابل ادامه‌ای نداری`. The layout refactor had replaced that user-facing phrase. Restored the established wording without changing access, enrollment or progress behavior. Other course-shard tests passed (23 passed, 8 not run after first failure); auth and operations DB shards passed. Foundation and Android results for the same head were still running at the time of this correction; verify them and the new exact-head CI.


### Regression correction — self-reported progress wording

The next course-shard run passed the pre-enrollment empty-state assertion and reported one further existing contract assertion in `student-private-media-db.spec.ts`: the dashboard must retain the phrase `علامت‌خورده به انتخاب خودت` when presenting the student's own video markers. Restored that exact wording and kept the explicit caveat that the marker is not evidence of playback or learning. The course shard had 26 passing tests and stopped after this single assertion; five later tests did not run. Auth and operations shards passed. Fix only this existing display contract, then rerun the full exact-head suite.


### Regression correction — preserve progress and practice display contracts

The existing database-backed student media suite also asserts the established home copy for an answered approved practice (`پاسخ تمرین کوتاه تو ثبت شده است.`) and the Tehran Saturday week boundary label (`این هفته (از شنبه به وقت تهران)`). Restored both in the matching live-data states; no progress calculation or practice decision changed. These are preservation fixes for the dashboard refactor, not new business semantics.


### Regression correction — retain the learning overview and personal progress route

The next course-shard run passed the earlier empty-state and self-reported wording checks, then found the existing student UI contract for a visible `نمای کلی یادگیری` heading and a `پیگیری یادگیری` link to `/student/progress`. Kept both within the Figma growth card (with the separate `مشاهده مسیر رشد` link retained). No progress data, eligibility, or navigation destination was changed. Continue exact-head CI.


## Student home Figma refinement and screenshot evidence

Exact prior head `c8509fbb7669027ca6eff69abf58907fef8c45fe` passed Foundation checks (including all three PostgreSQL/Auth shards) and Android Student APK, with both Android 9 and Android 15 emulator launches successful. The current follow-up explicitly matches Figma's LTR grid order with RTL card contents, aligns badge/link placement, presents related course and exam state in the next-step card, and prevents a completed previous attempt from being presented as the next exam. Added automated screenshots at 1440 × 1517 and 375 px; course-shard workflow uploads the artifacts for visual comparison. Exact-head CI is required; visual acceptance remains pending actual screenshot inspection. No public APK pre-release, merge, or deployment.


## Student home rendered comparison and mobile refinement

Exact head `f98d9211627237bacc59e1eb42f585cd4ff6656b` passed Foundation 48615595609 (four jobs) and Android 48615595510. Downloaded artifact 16437512550 and visually inspected actual desktop/mobile render against Figma reference 280:50/280:120. Changed only student home responsive presentation: 16 px mobile section gap, right-aligned tutor CTA, compact course rows with existing self-marker counts/mini-track, full-width featured/next actions, mobile badge placement and growth heading. Existing display/status/privacy/progress navigation contracts remain. Added database-backed browser geometry assertions and 390 × 844 viewport/full-page screenshots in addition to prior 375 px and desktop evidence. Real fixture contents intentionally differ from Figma samples; no fake OS chrome, no data/access changes. New exact-head CI and screenshot review required. PR remains Draft/Open, no merge/deployment.
