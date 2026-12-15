# Scope-bound counseling cases

`DENA_COUNSELING_CASES_ENABLED=1` enables an optional pilot. The only assigning
operator is the active institution member linked to the exact office through
their original approved institute role application. A broad ordinary member,
global admin, or unproven legacy institute account cannot assign cases.
The candidate must be an active verified-phone independent educator with an
approved, unended affiliation to that office, no broad staff grant at that
office, and not the reviewing manager. Existing course-team roles and
affiliation alone never grant any counseling case access.

Managers can explicitly assign/reassign/unassign a consultation or career
guidance order. Both foreign keys include institution scope, and only one
currently effective assignment is permitted. Previous rows remain for
history. Writes lock scope/order/eligibility and compare the last-known
assignment; changes and fixed system audit events are atomic.

The assignee sees only their currently assigned, non-cancelled case summaries
and eligible appointment time; no student identity, notes, messages, files,
payment operations or media credential is exposed. Very old entries are
paged using a currently authorized assignment. A recorded appointment is
visible only under existing payment and consent gates; no call is admitted.
A revoked affiliation, removed account verification, suspended account or
ended grant disappears from the next request. The pilot makes no changes
to recording, financial state, call admission, privacy retention or any
external service. It starts disabled, and only synthetic CI exercises it.
