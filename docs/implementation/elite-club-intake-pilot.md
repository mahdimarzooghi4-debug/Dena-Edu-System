# Opt-in Elite Club intake and manual membership

The pilot registers one review request per active authenticated student.
Students can view only their own status and reference. Active Dena admins may
record a preliminary review, then manually approve or reject membership (or
decide directly without preliminary acknowledgement). An admin cannot review
or decide their own request. Suspended applicants are unavailable for decision.
A row lock allows exactly one final decision even on concurrent requests.
A final decision records time and performer in the application and a matching
system audit event in the same transaction. Earlier intake/review data remain
valid and await decision after migration 0074.

The approved student can open their own protected member page; the rejected
student can see their decision, not a member page. The decision does not grant
any Dena role, educational result, recruitment, funds, capability, or support.
No automated eligibility or rubric is implemented. No extra profile, evidence,
free text or financial record is collected. Public and synthetic demo routes
remain unchanged.

The option is OFF by default. Keep `DENA_ELITE_INTAKE_ENABLED=0` unless the
authorized host explicitly opens the pilot after migrations and privacy
review. Only the disposable authentication shard enables the flag for its
PostgreSQL/browser test. It checks approvals and rejections at the real UI,
own-scope access, forged payload and bad origins, self/duplicate decisions,
and matching audit. This change is not a production or Render deployment.

Before expanding the pilot, publish the applicable criteria, guardian/data
notices, retention and any correction/appeal/reapplication policy. Admission
is not a guarantee of an opportunity or support; those workflows are separate
and remain unavailable.
