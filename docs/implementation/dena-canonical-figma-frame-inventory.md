# Canonical Figma reconciliation — initial evidence and visual acceptance gates

- Source: [Dena Ecosystem](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem), read directly on 2026-12-09.
- Implementation baseline: `de6c456aa0170d24dea483ffd7128f884d048ff0`, PR #103 Draft/Open; CI runs 48342501939 and 48342501937: all five jobs passed.
- The Figma Starter-plan MCP call limit was reached after page metadata and benefactor dashboard reference retrieval. Full per-frame export, screenshot collection and actual browser pixel comparison are not complete. No Figma mutation or runtime change in this audit.

## Product design inventory

| Figma page | Top-level frame containers |
|---|---:|
| [Website](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=39-3) | 13 |
| [Student App V2](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=267-360) | 160 |
| [Institute Panel V1](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=413-1750) | 45 |
| [Organization Panel V1](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=478-2) | 31 |
| [Benefactor Panel V1](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=500-2) | 27 |
| [Admin Panel V1](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=544-2) | 13 |
| [Provider Panel V1](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=570-17550) | 1 |
| Total | 290 |

These are top-level frame containers, not unique screens: boards, state collections and responsive variants are included. Nested board screens need individual mapping. Logo Exploration and both Design System pages are excluded from this product count.

## Direct reference comparison: benefactor dashboard

Frame [500:2130](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=500-2130), reference design context and screenshot retrieved (natural 1440 × 900). The design specifies a 260 px sidebar, 1180 px content column, 84 px top header, 32 px desktop padding, 20 px stat-grid gap, and 12 px cards. The implementation uses a 260 px sidebar, 32 px desktop padding, 20 px grid gaps, rounded-xl cards, and a 72 px minimum header. Actual rendered geometry and static asset equivalence have not been verified. Header minimum height is not proof of actual height. The design contains identifier search, sample counts, a growth chart and individual learner status; operational code deliberately shows available identity scope and unavailable report state instead of claiming unsupported learner data. Preserve privacy and actual data; do not copy mock values or create a fake search.

## Initial route candidates (68 matched to existing page files)

These are semantic candidates only; all remain visually unaccepted. A single route can represent multiple responsive or state frames. Provider nodes are nested in board 570:16142.

| Frame | Design | Existing route |
|---|---|---|
| [59:5](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=59-5) | Homepage | `/` |
| [134:37](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=134-37) | Course catalog | `/courses` |
| [145:94](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=145-94) | Elite club | `/elite-club` |
| [147:121](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=147-121) | Growth path | `/growth` |
| [147:323](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=147-323) | Assessments | `/assessments` |
| [147:464](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=147-464) | About Dena | `/about` |
| [280:50](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=280-50) | Student desktop dashboard | `/student` |
| [280:120](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=280-120) | Student mobile dashboard | `/student` |
| [287:78](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=287-78) | Student desktop full preview | `/student` |
| [287:238](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=287-238) | Student mobile full preview | `/student` |
| [349:937](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=349-937) | Student elite club desktop | `/student/elite-club` |
| [349:1039](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=349-1039) | Student elite club mobile | `/student/elite-club` |
| [353:1037](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=353-1037) | Student profile desktop | `/student/profile` |
| [353:1144](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=353-1144) | Student profile mobile | `/student/profile` |
| [413:2131](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=413-2131) | Institute dashboard | `/institute` |
| [413:2260](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=413-2260) | Institute courses | `/institute/courses` |
| [413:2379](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=413-2379) | Institute course detail | `/institute/courses/[courseId]` |
| [413:2668](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=413-2668) | Institute sessions | `/institute/sessions` |
| [414:2376](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=414-2376) | Institute students | `/institute/students` |
| [414:2751](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=414-2751) | Institute instructors | `/institute/instructors` |
| [415:2236](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=415-2236) | Institute question bank | `/institute/question-bank` |
| [415:2358](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=415-2358) | Institute new question | `/institute/question-bank/new` |
| [415:2470](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=415-2470) | Institute edit question | `/institute/question-bank/[questionId]/edit` |
| [416:2354](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=416-2354) | Institute academic supporters | `/institute/academic-supporters` |
| [416:2551](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=416-2551) | Institute access | `/institute/access` |
| [417:2129](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=417-2129) | Institute notifications | `/institute/notifications` |
| [417:2266](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=417-2266) | Institute support | `/institute/support` |
| [417:2624](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=417-2624) | Institute profile | `/institute/profile` |
| [418:2133](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=418-2133) | Institute mobile dashboard | `/institute` |
| [418:2218](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=418-2218) | Institute mobile courses | `/institute/courses` |
| [478:2130](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=478-2130) | Organization dashboard | `/organization` |
| [478:2271](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=478-2271) | Organization students | `/organization/students` |
| [478:2395](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=478-2395) | Organization student detail | `/organization/students/[studentId]` |
| [479:3045](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=479-3045) | Organization growth | `/organization/growth` |
| [479:3189](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=479-3189) | Organization reports | `/organization/reports` |
| [479:3330](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=479-3330) | Organization growth report | `/organization/reports/growth` |
| [482:2129](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=482-2129) | Organization course report | `/organization/reports/course` |
| [482:2342](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=482-2342) | Organization access | `/organization/access` |
| [482:2428](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=482-2428) | Organization notifications | `/organization/notifications` |
| [482:2517](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=482-2517) | Organization support | `/organization/support` |
| [483:2128](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=483-2128) | Organization new support request | `/organization/support/new` |
| [483:2214](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=483-2214) | Organization support detail | `/organization/support/[ticketId]` |
| [483:2318](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=483-2318) | Organization profile | `/organization/profile` |
| [543:15](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=543-15) | Manual student registration | `/organization/students/registration/[method]` |
| [543:54](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=543-54) | Bulk registration | `/organization/students/registration/[method]` |
| [543:77](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=543-77) | Organization API keys | `/organization/students/registration/[method]` |
| [500:2130](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=500-2130) | Benefactor dashboard | `/benefactor` |
| [500:2265](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=500-2265) | Benefactor students | `/benefactor/students` |
| [500:2954](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=500-2954) | Benefactor growth | `/benefactor/growth` |
| [500:3078](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=500-3078) | Benefactor reports | `/benefactor/reports` |
| [500:3186](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=500-3186) | Benefactor growth report | `/benefactor/reports/growth` |
| [500:3302](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=500-3302) | Benefactor course report | `/benefactor/reports/course` |
| [500:3439](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=500-3439) | Benefactor student report | `/benefactor/reports/student` |
| [500:3573](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=500-3573) | Benefactor access | `/benefactor/access` |
| [500:3684](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=500-3684) | Benefactor notifications | `/benefactor/notifications` |
| [500:3770](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=500-3770) | Benefactor support | `/benefactor/support` |
| [501:3880](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=501-3880) | Benefactor new support request | `/benefactor/support/new` |
| [501:3953](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=501-3953) | Benefactor support detail | `/benefactor/support/[ticketId]` |
| [501:4054](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=501-4054) | Benefactor profile | `/benefactor/profile` |
| [544:3](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=544-3) | Admin dashboard | `/admin` |
| [558:26215](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=558-26215) | Admin service accounting | `/admin/service-accounting` |
| [552:12354](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=552-12354) | Admin provider supervision | `/admin/provider-collaborations` |
| [501:4282](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=501-4282) | Benefactor mobile dashboard | `/benefactor` |
| [483:2471](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=483-2471) | Organization mobile dashboard | `/organization` |
| [570:16159](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=570-16159) | Provider profile | `/provider/profile` |
| [570:16280](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=570-16280) | Provider institute discovery | `/provider/collaborations` |
| [570:16411](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=570-16411) | Provider collaboration review | `/provider/collaborations/[collaborationId]` |
| [570:16560](https://www.figma.com/design/8Bo8BNS5LVQfTJhxwCYQmo/Dena-Ecosystem?node-id=570-16560) | Provider dashboard | `/provider` |

## Remaining acceptance procedure

1. Restore Figma read access after the current call limit; inventory remaining and nested frames, and retrieve high-fidelity design context plus screenshots.
2. Render actual role-scoped application views at reference dimensions, with controlled test fixtures only; verify assets, geometry, content boundaries and responsive states against the canonical frame.
3. Record route, node, viewport, exact SHA, visual differences, and domain/security exceptions. Implement grounded differences without inventing features, payments, membership or reports.
4. Re-run exact-head CI and record independent visual acceptance. Source branch parity, responsive overflow tests, and design metadata are not pixel acceptance.
5. Keep PR #103 Draft/Open; no merge or deployment authorization.


## Student home dashboard — reference node 280:50

On 2026-12-10, read access to the canonical file was available again (authenticated seat is View). Retrieved high-fidelity design context for node `280:50` and its child `280:59`, plus a 1440 × 1517 reference screenshot. The reference structure is: 80 px workspace header; 40 px page padding and 32 px vertical rhythm; separate greeting; AI tutor entry; current-course feature card; next-step exam card; three-card course row; two-column assessments/growth row; elite-club card. The operational page previously had a gradient greeting hero, extra KPI cards and a separate exam grid, which did not match this hierarchy. Implementation aligns the hierarchy and desktop navigation order while retaining only authenticated profile, currently entitled courses, published/previously attempted exams and the student's own self-reported completion markers. It does not copy sample names, course values, progress values or mock activity from Figma. The privacy shortcut remains as a small bottom link so an existing privacy function is not removed. Responsive browser regression checks 375 px overflow and section presence. Exact rendered pixel comparison at 1440 × 1517 and mobile Figma state comparison remain NOT ACCEPTED until a rendered implementation screenshot is captured and compared; no Figma canvas mutation occurred.


### Student home direction and visual evidence capture

The Figma reference uses a left-to-right layout flow for multi-column card ordering while keeping each card's content RTL. Added explicit layout direction to preserve the reference order for the AI tutor badge/text, course-card row, assessments/growth columns, section links and next-step course/status row. The next-step card only selects an unattempted future published exam after prioritizing an in-progress or startable attempt; a completed attempt is not misrepresented as the next action. The database-backed browser test now captures a 1440 × 1517 desktop viewport and a 375 px full-page mobile screenshot. CI uploads both screenshots as a short-lived artifact on successful course-shard execution. Visual acceptance remains pending inspection of those rendered screenshots against the reference.


### Mobile reference 280:120 — rendered evidence review

Exact head `f98d9211627237bacc59e1eb42f585cd4ff6656b` passed Foundation 48615595609 and Android 48615595510. Downloaded and inspected both actual browser screenshots from CI artifact 16437512550, including the 1440 × 1517 desktop and 375 px full-page mobile. Compared against the previously retrieved canonical frames 280:50 and 280:120 (390 × 844, including simulated OS chrome). The fixture uses one real entitled test course and actual test exams, not the three sample courses or mock metrics from Figma. Observed wrong-side tutor CTA on both viewports, mobile 32 px vertical rhythm instead of 16 px, narrow continuation/next-step actions, stacked course cards instead of compact rows, and wrapping growth heading. Align these with responsive CSS while retaining the existing practice status, progress caveats, progress link, and privacy shortcut. Mobile course rows use real marker counts and a decorative mini-track, not fictitious session/topic/provider values. Preserve the desktop grid and actual mobile touch navigation; do not reproduce the simulated OS time/battery indicators. Test mobile row direction, full-width actions, actual 16 px section gap and no overflow; capture both viewport and full-page evidence at reference width 390 plus 375 px regression. Desktop/sidebar asset equivalence, all responsive/state variants and new-head screenshot inspection remain pending; not pixel acceptance.


### Exact-head rendered review — 7711041b

Foundation 48759504875 and Android 48759504896 passed. Artifact 16509606507 is associated with PR HEAD 7711041b6de0118e0814e9d22f3414809d22caf0 and the CI merge ref 3c4e2661123dc1c254c9ba593ab8d9b579f8e8d1. Inspected the actual 390x844, full-page 390 and desktop PNGs against freshly retrieved Figma 280:120, 280:50 and full-preview 287:238 (the latter omits the tutor and is a distinct variant). Confirmed right-side tutor action, 16px mobile section rhythm, full-width mobile actions, compact course row and unwrapped growth heading. Remaining visible differences include the taller tutor card, narrower desktop action buttons, shared shell logo/icon dimensions, and full-preview state/card styling. This follow-up reduces mobile tutor line height and spacing, sets reference-based minimum action widths, and adds geometry assertions. Preserve all truthful course/assessment data, caveats, access and privacy links; no fake OS chrome. Shared-shell assets and full-preview state mapping remain pending; do not claim pixel acceptance. New-head CI and screenshots required.


### Shared student shell — rendered review of da4e5bc5

Foundation 48761510217 and Android 48761510253 passed. Downloaded exact-head visual artifact 16510793227 and inspected 390x844 and desktop images against previously retrieved canonical 280:120 and 280:50. The tutor action and desktop minimum action widths are now implemented and green; the course fixture differs from Figma by design. Remaining shared shell differences: mobile logo too small, header shortcuts too widely separated, bottom navigation icons/centers differ, desktop logo not centered and sidebar background white rather than the canvas color. This follow-up reuses the existing logo (not a newly exported asset), increases its mobile display box to 88x48 with contained aspect ratio, centers desktop logo, aligns mobile header and five equal nav columns, redraws book/document/pulse glyphs to match the reference visually, uses the existing bell for service center and refines the desktop notification control. Preserves at least 44px main mobile nav/shortcut touch targets, accessible labels, routes, active states, service-specific mobile nav and truthful account data. Icon paths are approximations, not exact Figma vectors; no simulated OS chrome. Added browser geometry checks at 1440 and 390. New-head CI and rendered review required; no pixel acceptance yet.


### Shared shell review and next screen — elite club

Exact head c2d69473d7a457accb9fccebde370772b5ab8546 passed Foundation 48763058466 and Android 48763058444. Downloaded artifact 16509649389, visually inspected actual 390x844, full-page mobile and desktop. Confirmed larger logo, centered desktop logo, closer header shortcuts, five equal bottom-nav targets, book/document/pulse glyphs and sidebar background. Remaining differences include logo raster background and exact vector/typography equivalence, dashboard full-preview variant, and truthful data-dependent copy/card heights. Accept the tested shared-shell geometry slice only; no pixel acceptance for the dashboard. Begin the next independent route, /student/elite-club, from high-fidelity Figma 349:1039 (390x844) and 349:937 (1440x900). Implement responsive heading, neutral unknown membership card, about card, four informational support cards in one/two columns, and preserve registration/evaluation and explicitly labeled demo links. Figma's member and active states are samples; no actual membership, benefits or operational support is inferred. Canonical support icon SVG URLs were retrieved but curl failed DNS resolution in the working environment. Do not copy temporary URLs or redraw substitutes; exact support icons and desktop star asset remain pending, as do the mobile about-card placement and full pixel acceptance. Add authenticated geometry and unavailable-state checks and capture screenshots in the course-shard artifact. No change to domain contracts, access, demo semantics or Figma canvas. New exact-head CI and screenshots required.


### Elite club rendered review — 78326cac

Exact head 78326cac95313692291235ead7797346669dc5db passed Foundation 48766466668 and Android 48766466714 after the older access regression was reconciled with the six links across two navigation areas. Artifact 16513622790 contains actual 390x844, full-page mobile and 1440x900 elite club renders. Compared mobile and desktop to canonical 349:1039 and 349:937. Confirmed neutral unknown membership, four unavailable support cards, correct right-to-left desktop columns and existing navigation without invented member or benefit data. The mobile about card unnecessarily precedes the support list, pushing it below the intended viewport, and desktop support cards have excess vertical spacing. This follow-up moves the about card after all four support cards on mobile while retaining the two-column status/about desktop layout; compacts membership explanations and desktop card gaps without removing copy or 44px action targets. Adds exact mobile ordering/gap and desktop column regression checks. Retried downloading the canonical book-open SVG via curl; DNS resolution failed, so exact static icon assets remain blocked and are not replaced with approximations. Pixel acceptance remains pending new-head renders and the missing assets; no runtime mock data or contract changes.
