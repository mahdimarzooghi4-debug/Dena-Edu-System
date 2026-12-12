# Elite club integration boundary

Source: PR #44 at `3a1d379ee82518b814a3d1c43e4af973a464dd6a`.
Target: integration/dena-unified (PR #103).

The source's signed-in club registration, evaluation, member, and support
routes are presentation previews. They do not establish authoritative membership,
applications, assessment results, opportunities, eligibility or benefits.
The target already has a separate synthetic `/student-demo/elite-club` flow
and an approved public landing page. Preserve these, rather than copying sample
results or editable evaluation answers into signed-in operational pages.

The known legacy route shapes and sample IDs are reconciled via the authenticated
student catch-all: overview, register, member, evaluation/question/status,
educational, teaching, welfare and business support. They show an unavailable
state and an explicit link to the separate demo, not a claimed personal state.
Unknown paths and IDs return 404. Existing public marketing and demo pages are
unchanged. No mutation endpoints, browser persistence, financial or employment
commitment, score, eligibility criterion, or actual membership is introduced.

Activation is deferred until an authorized business/technical contract and
real backend data, access policies, assessment governance, application lifecycle,
support allocation and tests exist. No production deployment is authorized
by this reconciliation.

## Demo navigation regression check

The separate synthetic registration confirmation links to
`/student-demo/elite-club/evaluation`. The no-segment evaluation route must open
the evaluation introduction rather than falling back to the club welcome page.
Only the six known question numbers are routable; unsupported steps return 404.
The browser scenario follows registration through the synthetic pending state
without making any write requests. It does not activate or verify membership.
