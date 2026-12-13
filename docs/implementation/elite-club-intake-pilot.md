# Opt-in Elite Club intake

This implementation only registers one review request per active authenticated
student and allows an active Dena admin to mark it reviewed (not their own).
Students can only see the reference and status of their own request.
Suspended applicants and the reviewer's own application stay out of that
reviewer's queue. The
database stores no new profile, identity document, score, or free-text data.
The review record captures actor and time; it does not grant membership,
eligibility, funds, notifications, or access roles. The two preview experiences
and actual membership/support boundaries remain separate.

The option is OFF by default. After DB migration 0072 and approval of pilot
privacy/retention, reviewer authority and support policy, a controlled internal
instance may set `DENA_ELITE_INTAKE_ENABLED=1`. Recheck code on the protected
student and admin entry points with accounts scoped to each role. Only the
synthetic auth CI shard enables it; never enable it on Render as part of this PR.

Before an operational club launch, document which reviewers may decide
membership, requirements and appeal/reapplication rules, any child/guardian
notice or consent, approved retention and erasure policy, and authoritatively
governed opportunities/benefits. The current record signals that an intake
review was recorded, not acceptance. There is intentionally no score or
manual allocation button. A withdrawn or duplicate applicant is not silently
converted into a member. Workflow owner must plan review access separately
if global Dena admins are not the approved cohort.
