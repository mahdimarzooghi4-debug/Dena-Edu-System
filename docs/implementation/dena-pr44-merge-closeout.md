# PR #44 consolidated merge closeout — 2026-12-11

## Merge strategy and exact revisions

The owner directed completion of open PR merges in large packages, before additional feature or Figma page development. Unified PR #103 was merged at main `4dff0511612606a7692f4f96f29a25eae346846e`; post-merge Foundation workflow 48770042885 completed all four jobs successfully. Its prior exact-head Android workflow also passed. All other source PRs have already been merged or closed with recorded dispositions.

Source PR #44 head `3a1d379ee82518b814a3d1c43e4af973a464dd6a` still diverges and cannot be merged mechanically. Its historical inventory is in [dena-unified-cross-branch-inventory.md](dena-unified-cross-branch-inventory.md), and prior semantic/security reconciliation in [dena-final-integration-checkpoint.md](dena-final-integration-checkpoint.md). The reconciliation commit has main as first parent and the exact old source head as second parent; its selected tree starts from main. Do not copy the full old showcase tree or overwrite current migration history, access rules, isolated demo behavior, security/privacy fixes, tests, or release configuration. Retain the source history, including nonselected assets and prototype variants, without making those variants operational.

## Selected residual source changes

- Student notifications: port the original centered 672px content width, retaining main's explicit support-only explanation, authentication and current notification component.
- Support ticket detail: port the source institute shell and return link for institute-only view, preserving existing admin-first and student-second role precedence, ticket and attachment authorization, date/time display, message overflow protection and operations permissions. No new read or write authority.
- Student exam result: port source links to the authorized exam detail and growth routes; retain main's existing deadline, result, sticky-header and overflow behavior. No exam scoring/reporting policy change.
- Extend existing PostgreSQL browser regressions for the three support role return routes, institute shell/overflow and student result navigation; preserve all previous denied-access checks.

## Conflict disposition (not full source feature acceptance)

| Area | Resolution |
|---|---|
| 0058/0059 service SQL and snapshots | Already reconciled as 0069/0070; preserve main journal and #45 history. |
| APIs, server models, security and privacy | Retain current integrated implementation and reviewed hardening; no automatic source overwrite. |
| Student/institute/marketing and demo UI | Retain current main except the explicitly selected ports above. Other source-only assets and UX variants remain recoverable from the second parent. |
| Unsupported institute creation/editing and elite club membership/support | Preserve authorized alternatives and unavailable states; no simulated operational acceptance. |
| PWA, APK distribution, CI and release | Preserve main policy/config and tests. |
| Residual exam reporting policy, real external service qualification, visual acceptance and nonselected variants | Track in [issue #104](https://github.com/mahdimarzooghi4-debug/Dena-Edu-System/issues/104); not approved, completed or silently dropped by this merge. |

All source paths not explicitly selected are resolved in favor of main's current tree for this repository merge, not declared semantically equivalent or product-accepted. The remaining review backlog is separate from the old PR. No new product policy, migration, credentials, demo publication branch change or direct deployment command. Exact new-head CI, review and explicit merge result are required. Render main has automatic deployment enabled; verify actual deployment separately.
