# Dena unified cross-branch reconciliation inventory

## Verified snapshot

Target PR #103: `0c3865bc094efd1f3dbbae2598fc136a966235fa`, main `9cfe1b095484440fabd2ebb7268bf78f612c2656`; 138 ahead, 0 behind. Foundation, three PostgreSQL/Auth jobs and Android Debug all SUCCESS (48089227573, 48089227809). All ten source PRs remain Draft/Open. No merge or deployment authorization.

Comparison uses complete non-truncated Git trees, path union and blob SHA + mode (absence is a value). For a source's changed paths relative to its recorded base:
- EXACT: target matches source path blob/mode, including deletion.
- BASE_RETAINED: target matches source base, not source. This does not necessarily mean missing capability; an alternative path, renumbered migration or intentional preservation may exist.
- DIVERGED: target differs from both. This is not a semantic acceptance claim.

## Counts by source PR

| PR | Source head | Base | Changed | Exact | Base retained | Diverged |
|---|---|---|---:|---:|---:|---:|
| #43 | 0e95d4fe8e7e20cb8ac2b61717d78f5d02ac1a1c | b4878be1b1fe49a289eded04553005ef1f0e2f48 | 10 | 9 | 0 | 1 |
| #44 | 3a1d379ee82518b814a3d1c43e4af973a464dd6a | cd0e18a05b2e9282cf109aae243868abb8d016af | 176 | 8 | 75 | 93 |
| #45 | a2eae8e5e02cff4da53ee0d5d7d4cfdc2d081c39 | cd0e18a05b2e9282cf109aae243868abb8d016af | 207 | 192 | 0 | 15 |
| #46 | 36f60efdcd6e25aa0e4d7c058d3d4a0bbca1f832 | 91aca2e843af8100ef983ec8142385757042420f | 25 | 24 | 0 | 1 |
| #51 | e2e508e35272ad469956dd94178189bc69a8b429 | a2eae8e5e02cff4da53ee0d5d7d4cfdc2d081c39 | 5 | 3 | 0 | 2 |
| #52 | 68f12b861c0fb7c6e12a97fc22694cba08efe95f | e2e508e35272ad469956dd94178189bc69a8b429 | 2 | 1 | 0 | 1 |
| #53 | 53f3ff63519bc6a8dd9b193f64141594108415b7 | 68f12b861c0fb7c6e12a97fc22694cba08efe95f | 6 | 6 | 0 | 0 |
| #54 | 638648b3c95dd1813f727a73344580e2741d7a65 | 53f3ff63519bc6a8dd9b193f64141594108415b7 | 10 | 7 | 0 | 3 |
| #55 | 1cecf1e3ae992b9b855beff1cc0fe35263e5531e | 638648b3c95dd1813f727a73344580e2741d7a65 | 25 | 24 | 0 | 1 |
| #56 | f996e6d9ffd776e5f8aa48e39f59c95e3a919aa1 | 1adebbb61399d4dec48506ad22bb2403fa362b59 | 4 | 2 | 0 | 2 |

Counts overlap across stacked PRs and must not be summed as unique changes. #46/#56 parity verified in the prior video/Android reconciliation record; no intervening runtime change. #55 cumulative versus common base: 247 paths, 233 exact, 14 diverged, none base-retained. #43 package.json integration preserves merged scripts. #51 divergences: package.json and CI workflow. #52: extended browser test. #54: both service-order pages and browser test. #46/#55: Android workflow path filters. #56: service-center navigation and strengthened browser test. No semantic sign-off inferred.

## PR #44 — full path inventory

Base-retained classification is a triage disposition, not completed review. All divergent paths still require semantic reconciliation and final code review, even where an earlier implementation phase exists. No unsupported business contract is invented.

| Path | State | Source blob:mode | Target blob:mode | Review disposition |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | DIVERGED | `b3bcdf8574aabb3fc64a3d227175779aa75637f6:100644` | `764b0bbf7818ce538b9cea8927e18e2035b3689f:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `docs/implementation/android-app-download-site.md` | DIVERGED | `ce7b28b191cc2e4faba7db325a5ba31b06b3259a:100644` | `6d3ff728f4764dd5973fd9a3a2ecd13554ae6998:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `drizzle/0058_dena_service_order_communications.sql` | BASE_RETAINED | `dd3c78dbeaa598ee2d4bdf68e122e77a1c02eec2:100644` | `absent` | REBASED: #53 ports service communications and no-show as 0069/0070; do not overwrite #45 migration history. |
| `drizzle/0059_dena_service_call_no_show.sql` | BASE_RETAINED | `ee2eeaf23c434bc126990974d8649c9cbb277539:100644` | `absent` | REBASED: #53 ports service communications and no-show as 0069/0070; do not overwrite #45 migration history. |
| `drizzle/meta/0058_snapshot.json` | BASE_RETAINED | `c9f69ede420d7f1b05b29baccc4f840ab7cd0d5f:100644` | `absent` | REBASED: #53 ports service communications and no-show as 0069/0070; do not overwrite #45 migration history. |
| `drizzle/meta/0059_snapshot.json` | BASE_RETAINED | `4446120af2d3064df849625b3cc151c7c8e87d86:100644` | `absent` | REBASED: #53 ports service communications and no-show as 0069/0070; do not overwrite #45 migration history. |
| `drizzle/meta/_journal.json` | DIVERGED | `c014c53d781c1f6cd88da04c28d81baf0c546581:100644` | `59db6e219b8327666363eb753ecc240d121b8904:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `private-assets/android/dena-student-android-v0.1.4-preview.apk` | BASE_RETAINED | `64218d2dc773c65d178999efcadf36bd677a2e6c:100644` | `absent` | OWNER_DECISION: preserve main download policy and pinned APK; see android-app-download-site.md. |
| `public/app-icons/dena-student-192.png` | EXACT | `8c8f9d4c819f060c391c44c5d52a350ab1dca939:100644` | `8c8f9d4c819f060c391c44c5d52a350ab1dca939:100644` | Identical path |
| `public/app-icons/dena-student-512.png` | EXACT | `aa6a37fc910f2d898f6a24105aef7decfe99a7d6:100644` | `aa6a37fc910f2d898f6a24105aef7decfe99a7d6:100644` | Identical path |
| `public/app-icons/dena-student-alternate-512.png` | BASE_RETAINED | `19f1a52021b75f0482cfca97bcdb8aab9d94589f:100644` | `absent` | VISUAL_REVIEW: compare referenced assets and existing approved public design; do not blindly replace. |
| `public/downloads/dena-student-android-v0.1.4-preview.apk` | BASE_RETAINED | `absent` | `64218d2dc773c65d178999efcadf36bd677a2e6c:100644` | OWNER_DECISION: preserve main download policy and pinned APK; see android-app-download-site.md. |
| `public/figma/website/elite-club-network.png` | BASE_RETAINED | `7a74eb2d80d7b40be89de5dac78a514190bafdb2:100644` | `absent` | VISUAL_REVIEW: compare referenced assets and existing approved public design; do not blindly replace. |
| `public/figma/website/role-dena.svg` | BASE_RETAINED | `b4ca6480f55eed419fef7d07a8ff345e267abc25:100644` | `absent` | VISUAL_REVIEW: compare referenced assets and existing approved public design; do not blindly replace. |
| `public/figma/website/role-institute.svg` | BASE_RETAINED | `9a2f6049adead4d9beb72f7e0daf1c59e57322fc:100644` | `absent` | VISUAL_REVIEW: compare referenced assets and existing approved public design; do not blindly replace. |
| `public/figma/website/role-organizations.svg` | BASE_RETAINED | `98ca3e514f9e615126d5e9645cc4ee8541b14316:100644` | `absent` | VISUAL_REVIEW: compare referenced assets and existing approved public design; do not blindly replace. |
| `public/figma/website/role-provider.svg` | BASE_RETAINED | `3567dc45ebb824f3b648e7ed1d5ae1bde4644380:100644` | `absent` | VISUAL_REVIEW: compare referenced assets and existing approved public design; do not blindly replace. |
| `public/figma/website/role-student.svg` | BASE_RETAINED | `deae4c93d329fc5709b347f3bb994b3904ababd9:100644` | `absent` | VISUAL_REVIEW: compare referenced assets and existing approved public design; do not blindly replace. |
| `public/images/dena-course-chemistry.png` | BASE_RETAINED | `f9e45bcfc43625eff56a93e79726bb7405afaf60:100644` | `absent` | VISUAL_REVIEW: compare referenced assets and existing approved public design; do not blindly replace. |
| `public/images/dena-course-math.png` | BASE_RETAINED | `4f342f0d201e79431f849259520396d797edf0a4:100644` | `absent` | VISUAL_REVIEW: compare referenced assets and existing approved public design; do not blindly replace. |
| `public/images/dena-course-physics.png` | BASE_RETAINED | `bdc66d161400d90be32d1bfa56f80eba19e26173:100644` | `absent` | VISUAL_REVIEW: compare referenced assets and existing approved public design; do not blindly replace. |
| `public/manifest.webmanifest` | BASE_RETAINED | `aa10c7190fb6595597090e5f2bbb8c25f957fffe:100644` | `absent` | PWA_BOUNDARY: separate scoped synthetic worker/manifest exists; inspect residual packaging and layout differences before acceptance. |
| `public/offline.html` | BASE_RETAINED | `379839f108dd1e10893b84e71ec5148c79f7cc02:100644` | `absent` | PWA_BOUNDARY: separate scoped synthetic worker/manifest exists; inspect residual packaging and layout differences before acceptance. |
| `public/sw.js` | BASE_RETAINED | `5a9499d0e75bffc2414ed48a7e059a9fe63edda9:100644` | `absent` | PWA_BOUNDARY: separate scoped synthetic worker/manifest exists; inspect residual packaging and layout differences before acceptance. |
| `scripts/prepare-next-standalone.mjs` | BASE_RETAINED | `4f398e9c18e59c65927656b4d61164ac84c9a01f:100644` | `3d2ea7799bb8f8af6b11224045620c1b69c4ec69:100644` | PWA_BOUNDARY: separate scoped synthetic worker/manifest exists; inspect residual packaging and layout differences before acceptance. |
| `src/app/api/institute/exams/[examId]/route.ts` | DIVERGED | `30a5e805ed7d6f84f2f9be58e1a89d9bd1ddee6a:100644` | `473e660a52ed6e84ef90f92707d6be34247d2e1e:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/api/institute/question-bank/[questionId]/route.ts` | DIVERGED | `a48e54e844f7d73032fcca8f28bd6adbd8ab2e4d:100644` | `06b0af28cf10d80f4bac157642372deb4cc2ba23:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/api/institute/service-calls/[callId]/route.ts` | DIVERGED | `b7a7e093e303d49c3b6a24798a141a799e4036b1:100644` | `589ea512d1dacd83148199559fdf3555a6412f61:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/api/service-orders/[orderId]/attachments/[attachmentId]/route.ts` | EXACT | `62e7741ef63f44e2c9b14cf677108dd368faf4c2:100644` | `62e7741ef63f44e2c9b14cf677108dd368faf4c2:100644` | Identical path |
| `src/app/api/service-orders/[orderId]/attachments/route.ts` | DIVERGED | `b4888a11a16cbad257eacdb4241629601ede1831:100644` | `9391c66607fb7aafdaff76fc1da91fcabc2db7a6:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/api/service-orders/[orderId]/messages/route.ts` | DIVERGED | `4b82efea569389664cab898a96d76bdddfb3fe36:100644` | `118afd9b9d562d95eaf63df6b0cf576c0bb6ca72:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/download/android/apk/route.ts` | BASE_RETAINED | `a7908c51996ac923d50348bc95c8948fc1fc2a54:100644` | `83dbcb4f42f52d409504136271d1d4e1504f4162:100644` | OWNER_DECISION: preserve main download policy and pinned APK; see android-app-download-site.md. |
| `src/app/download/android/checksum/route.ts` | BASE_RETAINED | `1d746be6a19f9abf6311eda352d1ba6faec46201:100644` | `5c6067117867245ed5eecead3d3dd4b45d70859a:100644` | OWNER_DECISION: preserve main download policy and pinned APK; see android-app-download-site.md. |
| `src/app/download/android/download.test.ts` | BASE_RETAINED | `16cc858cd76825894e9244389c994c793e6bb1f0:100644` | `c549f65802b51433925f6ac6996a134a83f0a711:100644` | OWNER_DECISION: preserve main download policy and pinned APK; see android-app-download-site.md. |
| `src/app/download/android/page.tsx` | DIVERGED | `339d1a5a4155fbb08adee18736f019f9147165f0:100644` | `128a704fd1c338aeeb7d826fe1880399adbdfbf3:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/academic-supporters/opportunities/page.tsx` | BASE_RETAINED | `d96743d9656563d230ff6c63c7fbaf0eec9d195e:100644` | `absent` | DEFERRED: source preview without authorized operational create/edit/opportunity contract; do not activate. |
| `src/app/institute/academic-supporters/page.tsx` | DIVERGED | `d6d32d8cfca810d1f97d24422fd5f12ba4addb61:100644` | `1348d50a25364a9a505d35fd185c5fbc256fd77d:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/access/page.tsx` | DIVERGED | `34fe93949079826d8bb76d70859bad7c6236a290:100644` | `cd13256796ae98c25b3feaa4bc49af04dd248612:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/courses/[courseId]/edit/page.tsx` | BASE_RETAINED | `fc5393a2c08281639f5b0de7a748f21572485fb7:100644` | `absent` | DEFERRED: source preview without authorized operational create/edit/opportunity contract; do not activate. |
| `src/app/institute/courses/[courseId]/page.tsx` | DIVERGED | `6e60915777ddcbe2bc29f1168bf9116fa87801d3:100644` | `3f7f90da36279e96bc4e022258aa1c1c2d54e9a9:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/courses/new/page.tsx` | BASE_RETAINED | `5aeee2eaab697b0c944f97ecaa91a74daac33309:100644` | `absent` | DEFERRED: source preview without authorized operational create/edit/opportunity contract; do not activate. |
| `src/app/institute/courses/page.tsx` | DIVERGED | `013054a2fada7f05a695b0de1b9f152e017f7e2b:100644` | `6eaf77d15a2fcf7ec7ebf34307091b39b7645250:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/exams/[examId]/edit/page.tsx` | DIVERGED | `3fea4d3d12acddd759a336893d96993f9fa68246:100644` | `d51f12135aac55d254718cfdb795624c8e53203b:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/exams/[examId]/page.tsx` | DIVERGED | `88773ef4bc006741562978b3a78c3607ebc1fcec:100644` | `e54c741dfe628ddb490f33fbda7b0a854a558720:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/exams/national/[examId]/page.tsx` | DIVERGED | `d670e15067daf1034e0d7630da6dafa4c3553c20:100644` | `9104f7a910cbd78ab56bf460687f7fa46a149a4b:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/exams/page.tsx` | DIVERGED | `5b52e0d7f9b2f1d313f0edb9791ef05fed1dd3ba:100644` | `aeefeae0fe0fce6d02af61e43d7ab1939fcc975b:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/instructors/[teamMemberId]/page.tsx` | DIVERGED | `c1287059671c3967d6c19acce73f6b3a47a475f0:100644` | `d2a396a4704829b939db2fd6dfb58230fc620a48:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/instructors/page.tsx` | DIVERGED | `c9a27944d4cba1dda9d764ec2bc86fb00797e751:100644` | `3ae9549d532d4b959ac51e6ddd415da8d7a0a144:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/learning/page.tsx` | DIVERGED | `fde54afec3c14b109b4bf2e2e37b476cb304236e:100644` | `99d1281754951c6ef230fc4bb42a031944a4f0b6:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/notifications/page.tsx` | DIVERGED | `0ff49992372fa8f34ba3526b22f31efb909f338f:100644` | `ae6c44d8346aa582d98082ff174f25b2e4796995:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/page.tsx` | DIVERGED | `aa0f8794725115b8708c8c67dc9ca9fecbe9f5b4:100644` | `b2fa01547428e807793f292416b1ab6da1aca9c7:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/question-bank/[questionId]/edit/page.tsx` | BASE_RETAINED | `5e71e41c054de40299d680f8403a6a808d87d81b:100644` | `caa5501d45a010f238de5f56f32275892f507039:100644` | EXISTING_ALTERNATIVE: current list supports real create/edit/delete; dedicated route UX still to reconcile. |
| `src/app/institute/question-bank/new/page.tsx` | BASE_RETAINED | `19022269653f6ca3eb52f7a3257f2549e750ef6f:100644` | `86b4c7cb1854f14535263e7b7cc9a581ca526824:100644` | EXISTING_ALTERNATIVE: current list supports real create/edit/delete; dedicated route UX still to reconcile. |
| `src/app/institute/question-bank/page.tsx` | DIVERGED | `7a0319c758089798fe1645de49716c92e5827bad:100644` | `bbd47431a58e2342fd1e6dd522b35a924c72037a:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/service-orders/page.tsx` | DIVERGED | `d8a5b4865c57594e8ab4f249e1501405733ab534:100644` | `141963aeff5e17300c7c1315379311f1a294cdc6:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/sessions/[sessionId]/edit/page.tsx` | BASE_RETAINED | `6f8c7a483af8298841b715afa97a0c8dcad5148e:100644` | `absent` | DEFERRED: source preview without authorized operational create/edit/opportunity contract; do not activate. |
| `src/app/institute/sessions/[sessionId]/page.tsx` | DIVERGED | `582d9f04a6d6d809c0c7797ec434a7f275b3a3cf:100644` | `a2be9eb50eb6c76c54d42e3ecb1b78b3a49f914d:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/sessions/page.tsx` | DIVERGED | `07a757eae53356c38694b94f2ad8d80110790c54:100644` | `33d7451d86c3f5611110cc745eff2885da7be6b6:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/students/[studentId]/page.tsx` | BASE_RETAINED | `673e0ea2193b570255ee022b218bc38d9c13d18d:100644` | `absent` | EXISTING_ALTERNATIVE: exact enrollment dossier instead of ambiguous student-level lookup. |
| `src/app/institute/students/page.tsx` | DIVERGED | `ba0a0408515c5bbd37379ab168a7f9677b3ed0b2:100644` | `f3e21d1cdcf935c4dd932e0a866eea4e262cd205:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/institute/support/page.tsx` | DIVERGED | `73518f7fb869c1c5dca4961023bff8e0e9c61a8a:100644` | `90f4b52fd49eedd4ecdbe707e569283e093e788d:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/layout.tsx` | BASE_RETAINED | `e38c41a643b28b2f0b0b483c56d3ca3fa8e1db78:100644` | `1aee786846e1d8d59df0a2760876656bade50018:100644` | PWA_BOUNDARY: separate scoped synthetic worker/manifest exists; inspect residual packaging and layout differences before acceptance. |
| `src/app/service-orders/[orderId]/messages/page.tsx` | DIVERGED | `6ad8704da80671ccfefabbee29e2f9e5cd1412e7:100644` | `1e7406871f62c74b5898461e2852ce8b46b2b947:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student-demo/[[...section]]/page.tsx` | DIVERGED | `b6db0cdb0c49d2f4ede07189a43551d52d2b6479:100644` | `3c964013037a3eee0487fe4be2b305fd9df74282:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student-demo/install/page.tsx` | DIVERGED | `c5c3901444a3bf34f2e698134024cc27cae317dc:100644` | `0d8ed10bd086c5332809fa10809e0ea1002a4fa2:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student-demo/video-consultation/page.tsx` | EXACT | `0587037d8659f561e5908dc80b0237bf7bb2c3dc:100644` | `0587037d8659f561e5908dc80b0237bf7bb2c3dc:100644` | Identical path |
| `src/app/student/assessments/page.tsx` | DIVERGED | `2e3e50dda60f546595980682e0b6fc2d001b2271:100644` | `50e2146ab9b33c971dbddef8739db0a793cff8aa:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/courses/[courseId]/conversations/page.tsx` | DIVERGED | `e33163c15af3d256e0594ffdcbe95de16046b96c:100644` | `a6fd468eb295aa7f1f618c730c7643b725b6c52e:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/courses/[courseId]/page.tsx` | DIVERGED | `0ea6817d091bb3079aecad9fe9d2929599cc265d:100644` | `a737fec451bfe9880cf91be8ceeb97a34acdec0f:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/courses/[courseId]/team/[teamMemberId]/conversation/page.tsx` | DIVERGED | `2433bd981cfa734307f61669b8bdd7cab5976ec9:100644` | `660dbc3c51a37a2d5f561c4955097a6be7055a0b:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/courses/[courseId]/team/[teamMemberId]/page.tsx` | DIVERGED | `f776bc1bac01575deb83d446de69b308abf59548:100644` | `2ce2081c5d07b2ef0fc9efaeb4f9143720a7dd4e:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/courses/[courseId]/team/[teamMemberId]/problem-solving/page.tsx` | BASE_RETAINED | `157b2bf50e9289a74c146771860ad2b07cd42c41:100644` | `absent` | EXISTING_ALTERNATIVE: team member list plus dedicated request and exact session detail. |
| `src/app/student/courses/[courseId]/team/[teamMemberId]/problem-solving/request/page.tsx` | DIVERGED | `e925d98cf2b11c888929411ada75f60e6aadf49c:100644` | `4edfe58f79a7cd673bb8e1d0159e1b3e48ecf7b6:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/courses/[courseId]/team/[teamMemberId]/problem-solving/sessions/[sessionId]/page.tsx` | DIVERGED | `961dbac617a7d00c02909ec785504bd1a5b19163:100644` | `9f93edc49b64acfe8c4909955055d1a87306221c:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/courses/[courseId]/watch/page.tsx` | DIVERGED | `d007bcb7cdc66393510d2cdac5c48722ec8cbdee:100644` | `d61c3e0f0691a0c03969da95d72baf5e1035d11d:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/courses/page.tsx` | EXACT | `dff3ed83463efd03c35c4f858f8637343bec55d9:100644` | `dff3ed83463efd03c35c4f858f8637343bec55d9:100644` | Identical path |
| `src/app/student/elite-club/business-support/[opportunityId]/active/page.tsx` | BASE_RETAINED | `2a1bf0367fab7a0d638d8427211b00edfa3804ff:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/business-support/[opportunityId]/ended/page.tsx` | BASE_RETAINED | `64f7c4dc05ca1a3f2b2ef7b1e1a5a97a867c2ec7:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/business-support/[opportunityId]/interest-submitted/page.tsx` | BASE_RETAINED | `93f72e02d41f6d8b8cdea362ef3ea9e471a1c54d:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/business-support/[opportunityId]/not-eligible/page.tsx` | BASE_RETAINED | `d61d8e3bb85ec351aac3df15c3a0912ba1c839aa:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/business-support/[opportunityId]/page.tsx` | BASE_RETAINED | `4a667f0037a07841f06f4b175240a61a61c2e71f:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/business-support/[opportunityId]/pending/page.tsx` | BASE_RETAINED | `11250963fea25bf12be1f60a54964da239f6ce3b:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/business-support/[opportunityId]/request-submitted/page.tsx` | BASE_RETAINED | `ad56e18f9a08dc3a4e6c95b85ddcc7fb9a3f5d1f:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/business-support/page.tsx` | BASE_RETAINED | `7e7f6af9b20f363c355fba2437d440ffd80b1f4a:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/educational-support/[opportunityId]/active/page.tsx` | BASE_RETAINED | `b9fcdfd7f48cced43b556a14a05d1d92a4b30f4d:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/educational-support/[opportunityId]/not-eligible/page.tsx` | BASE_RETAINED | `a0dcc638b02fb632e026da4b15e6c24ec33e3b1c:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/educational-support/[opportunityId]/page.tsx` | BASE_RETAINED | `879e64fbb118e8b332381f7473bb9b65641482bf:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/educational-support/[opportunityId]/pending/page.tsx` | BASE_RETAINED | `d12d898845d18b44f8f11ac6b7f0aafa0dec43a3:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/educational-support/[opportunityId]/request-submitted/page.tsx` | BASE_RETAINED | `71b7832a5d2e643d84abae03a16cff480c60b7ee:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/educational-support/page.tsx` | BASE_RETAINED | `7ef6e60e71a9de2af7e5249d9bc5f54cdb081286:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/evaluation/page.tsx` | BASE_RETAINED | `8feacec5709f41f3969f87aee03ae34713ffa5eb:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/evaluation/question/page.tsx` | BASE_RETAINED | `70941186b20cf1982ddb9ff0bef25532908a1528:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/evaluation/status/[state]/page.tsx` | BASE_RETAINED | `3092df6f3b87b293d540d147a00af27ce78dad8d:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/layout.tsx` | BASE_RETAINED | `7f55d98d0f8e1b9e28630ec09f804d49d5bd0543:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/member/page.tsx` | BASE_RETAINED | `1ab370ff153bd134595a289be1f55092b31d08a4:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/page.tsx` | DIVERGED | `c90525fef3445d88fb53f63fc32916590366288b:100644` | `778ebbb7be9f70d9b47f40402c14f3ef86d3f922:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/elite-club/register/page.tsx` | BASE_RETAINED | `29219c91fb6f21113507c950481cf31c52772e75:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/teaching-support/[opportunityId]/interest-submitted/page.tsx` | BASE_RETAINED | `5cbdf75fec1fe90b491a2d9842adf8a1d7a801bf:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/teaching-support/[opportunityId]/page.tsx` | BASE_RETAINED | `f5846438f31f4683a25812894a941d8c7004192a:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/teaching-support/page.tsx` | BASE_RETAINED | `f16c3134f45d7d939e75ac22807fb452e6f34019:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/welfare-support/[supportId]/active/page.tsx` | BASE_RETAINED | `015cbc81f8a6510d1b851653bc60a3231a64afea:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/welfare-support/[supportId]/ended/page.tsx` | BASE_RETAINED | `342714bd7f2c7b35bd4fe0529da2f66c4f55f24f:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/welfare-support/[supportId]/not-eligible/page.tsx` | BASE_RETAINED | `007cac5ed4acc19c602668119a7bcd7dd7891d18:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/welfare-support/[supportId]/page.tsx` | BASE_RETAINED | `f7871a01f1afe6ad9c15b1c3c8e3cd4e9fbf6d66:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/welfare-support/[supportId]/pending/page.tsx` | BASE_RETAINED | `810ec74415b73114b64d05f06595880177922540:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/welfare-support/[supportId]/request-submitted/page.tsx` | BASE_RETAINED | `7aaa30519b9c3660bb5a500194403f976453b25f:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/elite-club/welfare-support/page.tsx` | BASE_RETAINED | `0ddcab152b0e0714d609f77c72a7413634dd7094:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/app/student/exams/[examId]/page.tsx` | DIVERGED | `f08d7c29e82de8f495d95cecda6cd3cbe3c1ee1d:100644` | `9525ea2d67ed1307a91328b63988c2b8d0bcb09c:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/growth/page.tsx` | DIVERGED | `c8220d28aa81331adf10ea694c2f960068a992fb:100644` | `cef6a4b421e9aaa183e29973f3293db8365f7799:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/notifications/page.tsx` | BASE_RETAINED | `d1c0d4c2c43ff2b574db295d222d3ff45a8b066f:100644` | `bc9f8c4bc7e3795960bed33bc9691316e6307d2a:100644` | REVIEW_REQUIRED: inspect source delta and target behavior. |
| `src/app/student/page.tsx` | DIVERGED | `c727e3b2f45be59607de59367c83ed52c7582874:100644` | `51387c548c46d9455c1561adcbf31ec586bac82a:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/privacy/page.tsx` | DIVERGED | `c071505cbbbefe7b07c63d7778c93a9c43e53bb6:100644` | `bd9ed558d7f00e218a87abb39a6e3591a2373d9f:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/profile/page.tsx` | DIVERGED | `e1f503fd77f56de1db15bde9a8124dced2fdec0f:100644` | `b29ebdb86121023a177ac53c94a6d919fd1fb6e8:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/profile/phone-change/page.tsx` | DIVERGED | `3cd1239841970a4afc5570959813318fe5af98e5:100644` | `6f522697f42326328b610a324e822365a694268b:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/services/[serviceId]/page.tsx` | DIVERGED | `6f3a355917f7e364519a0be3935a4b7b121d31d5:100644` | `38c6479558f11bb7b4d91393d397c19ae5633ec2:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/services/orders/[orderId]/consent/page.tsx` | DIVERGED | `617e87e1e6727e0870b37aac2e807b588e0d8641:100644` | `c2ec6b28c785caa98fa7574c64dea046d2e20a2e:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/services/orders/[orderId]/page.tsx` | DIVERGED | `b6fa150bbf7b21a4565034b728591c144db78607:100644` | `6b8b3e80c33e9a56c02f3c326d8f147e2894f513:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/services/orders/error.tsx` | BASE_RETAINED | `6022bddf7f4c714325ff3dfb94859a28aea2a877:100644` | `absent` | REVIEW_REQUIRED: inspect source delta and target behavior. |
| `src/app/student/services/orders/loading.tsx` | BASE_RETAINED | `f3fc8ee6777faddf8b37a8696bf83554f0d4cd40:100644` | `absent` | REVIEW_REQUIRED: inspect source delta and target behavior. |
| `src/app/student/services/orders/page.tsx` | DIVERGED | `6b74259e5711e0e890d55a55678569d47e80e9e5:100644` | `ed5f7b6d5773677eb4d18c4b2187b71b9b232fea:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/student/services/page.tsx` | DIVERGED | `9a8e4d4f5635d197d0b8d82b2379ba309f0e49a3:100644` | `f5799b117b8509794be60e8568c46a453f8a273c:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/app/support/[ticketId]/page.tsx` | BASE_RETAINED | `bc4143bd8e8a1bd8151ae53e94db25a2e393ec43:100644` | `738da8690aeb68fd6fd2b06f5ae2a37e58310c9d:100644` | REVIEW_REQUIRED: inspect source delta and target behavior. |
| `src/app/support/page.tsx` | DIVERGED | `adbb4ba51421183be1ba58d7692fe75829059a4d:100644` | `451865f369e30abbc0c382bcbdbcfaec9bc8125b:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/assessments/exam-creation-form.tsx` | DIVERGED | `25e6fa9e13f70aad8c6e585fceab6c8ec4988ad6:100644` | `26164d1932227fa03368edfe90a2480125f81699:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/assessments/exam-report.tsx` | DIVERGED | `d516f1a3e97adbef64740ca7c139d2a91a567b0b:100644` | `17f2c3bd1c3ba49b7da5106415617efb126ea995:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/institute/institute-shell.tsx` | DIVERGED | `298512099f9897cee261c8364c3e22ef7b0ddc22:100644` | `c6df6dd4d354c017a8e21e4f0267eb0780f4dfa5:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/institute/notification-read-controls.tsx` | DIVERGED | `6fa3ac4164e4d90be6932078d2244ebccc5b36b2:100644` | `e9545815dd58457f18bc10bd89b3508983c3b9a1:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/institute/question-form.tsx` | DIVERGED | `a535966895c280a2af79f1326cf3c05f53c933e4:100644` | `6b03080826c3702e19422dc34e9b767e70d4d74e:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/institute/service-call-management.tsx` | DIVERGED | `6f9958a0b369bdf808461c5d720c1e25285cc6d4:100644` | `b2d403e6bf34095f2df88c224d75d91f186c3a06:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/institute/student-growth-filters.tsx` | BASE_RETAINED | `0b14613393b76c068de62d9cf5854843a3b9fdad:100644` | `absent` | EXISTING_ALTERNATIVE: server-rendered filters and exact enrollment growth view. |
| `src/components/marketing/dena-public-pages.tsx` | DIVERGED | `1217c4d676876d536aaefd26912d5a55d60de54b:100644` | `178b36d09fcc1390ccd59672fc22b4180b88ea57:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/pwa/install-button.tsx` | DIVERGED | `851912fd942de4ebaaf9049b40eb812f42ff4bd4:100644` | `7d8b08a9c31c8fb51660d9fe8a7f59625e43b39d:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/pwa/registration.tsx` | DIVERGED | `c4725378e8e44ba761767d58ab330b5eab09f1f5:100644` | `4d256b789137d7b35a721d1edad8dca3a9f1ce1b:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/services/consent-status-refresh.tsx` | BASE_RETAINED | `2c7e46f2339e7d12177af9e3ea2787fbf20e1d0a:100644` | `absent` | REVIEW_REQUIRED: inspect source delta and target behavior. |
| `src/components/services/livekit-call-room.tsx` | BASE_RETAINED | `47da94b046e21ace8ffa7ea828aa40b3633ba501:100644` | `9d2124d2f51712323153a091ebc9d23aa95319fb:100644` | REVIEW_REQUIRED: inspect source delta and target behavior. |
| `src/components/services/service-order-conversation.tsx` | DIVERGED | `8ca33626a18bb91275a8b957effe0f050012c294:100644` | `ff3a2aeb1e207bd23b68122166d9a98dc87dc0b5:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/student-demo/service-center.tsx` | DIVERGED | `8df5796457518e34106f1f8e9f7dfe324679319e:100644` | `9d33c18d6c8356d97d9528e740a1fb91d09c1c7e:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/student-demo/video-consultation-demo.tsx` | EXACT | `943f2a0c62fd693dd5fa9bc257ad1823406472d0:100644` | `943f2a0c62fd693dd5fa9bc257ad1823406472d0:100644` | Identical path |
| `src/components/student/club-evaluation-preview.tsx` | BASE_RETAINED | `0baaed49f48e4dc8aef62a2b068403921607424b:100644` | `absent` | SAFE_ALTERNATIVE: authenticated unavailable states and separate demo; see elite-club-integration-boundary.md. No operational membership. |
| `src/components/student/course-conversation-composer.tsx` | DIVERGED | `dfa015863580a9bdc430fbc08f4b4b210955d122:100644` | `a2391373d5f825e1851fa3bc1e75f89937e6fe90:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/student/learning-assessment-card.tsx` | EXACT | `1aae891edacc1cbf8a2f04319a19e8628e253754:100644` | `1aae891edacc1cbf8a2f04319a19e8628e253754:100644` | Identical path |
| `src/components/student/phone-change-wizard.tsx` | BASE_RETAINED | `0a2bcf8b879f92e99adf1da201c239afa95e99b8:100644` | `absent` | REVIEW_REQUIRED: inspect source delta and target behavior. |
| `src/components/student/problem-solving-request-form.tsx` | BASE_RETAINED | `33d2afac342dfddde71c807195bba20e32b1a2c1:100644` | `a96a7d132f324809e63d7d9c97b39e7388671b67:100644` | REVIEW_REQUIRED: inspect source delta and target behavior. |
| `src/components/student/student-exam-attempt.tsx` | BASE_RETAINED | `f6da07e1dc3b94f18c3164f1150d74caf285f0bb:100644` | `77b7224b951f80bf9f7dcf5542ae6d4b05a90f07:100644` | REVIEW_REQUIRED: inspect source delta and target behavior. |
| `src/components/student/student-exam-card.tsx` | DIVERGED | `9fa39d6a9c24e198ed2885016d5229e96be4fc53:100644` | `30672145287e0655368d6a5217a2d05f3c63d55b:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/student/student-exam-start-action.tsx` | DIVERGED | `62087455e908d901d5b93dfc6b0a453408da0b2a:100644` | `da48769383609412df7f92aa0cf0e5bcd35c98d7:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/student/student-shell.tsx` | DIVERGED | `c5e1e43d4a8db1f761f2a9edb7bc466562ec6281:100644` | `6a83c0f1e79ba3da734fc332b36736c5f756b6be:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/student/video-progress.tsx` | DIVERGED | `0d0ec9d47bd95ef2af98948b40d71417d34438a3:100644` | `659c1ead330fcae58826350291daa7bee64028f6:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/support/support-notifications.tsx` | DIVERGED | `ce9ea65518c1cdb27df6f24e8b02a325ec15c7c0:100644` | `7fd5aacc0b4be4867c2cc1e5939084d417b31e5c:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/components/support/ticket-create-form.tsx` | DIVERGED | `05fa598a080c2d708c5500d9bc9851659277db40:100644` | `1871495ccf007bb6c0ad3181e5163856280af357:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/db/schema.ts` | DIVERGED | `21f2d08e18c44c8d9a75eab5bbbf4275bed78ae9:100644` | `a7c242250a5d884ab46d586af3bc5e2c03ed5076:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/admin/audit.ts` | DIVERGED | `2e937934f7b7a1c85541f898cc6c3ef61dddff32:100644` | `5aea346192c974ec955777541c9b868dfbc9461f:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/assessments/exam-management.ts` | DIVERGED | `4614b55c7770edb2f6b90e4208be82d73443f761:100644` | `db2ab38595df2452a9c20c887c46c2f54ed2357e:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/institute/academic-supporters.ts` | BASE_RETAINED | `124ab435bdd53cac9f36f5e31067a0c5b054591d:100644` | `absent` | EXISTING_ALTERNATIVE: scoped role-separated team-directory and exact instructor assignment; inspect residual source semantics. |
| `src/server/institute/access-directory.ts` | DIVERGED | `8a592a649ff22a378ad3e539516ee519747e925d:100644` | `98bf558f22e2d6491038c5bd179ebefcd67cd33d:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/institute/course-detail.ts` | DIVERGED | `f04912790b1cd22896c31c38171470be21a57120:100644` | `7d0151f8f6c2c3b1b585660bbbfbefb477b12cb0:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/institute/course-team.ts` | BASE_RETAINED | `4ff59454eeee41c965a783006ec7834ca878e39b:100644` | `d64ee60c1f18b2040bb87d6995f39397483b170f:100644` | EXISTING_ALTERNATIVE: scoped role-separated team-directory and exact instructor assignment; inspect residual source semantics. |
| `src/server/institute/dashboard.ts` | DIVERGED | `c4c5f9ecceb3fa3f6543dc06f805a9f97162293f:100644` | `b42c1890e451cb626a41275adcea6b24f9ab2547:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/institute/question-bank.ts` | DIVERGED | `0139891c6b35e27e6b114c13b83224e6b85c8988:100644` | `698ba26d4d335f99e0dc5ddc5d513d83363ac3c1:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/institute/service-calls.ts` | DIVERGED | `1ff1d723c7382b96cd2294bc2f4e321398ca8d00:100644` | `e1563061bdf16e67617d00717670a5273c1222fb:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/institute/students.ts` | DIVERGED | `f2bff392c5e71c5cb34f186278f914caa7e372a8:100644` | `bee2ab2692676823e61416b03409750f6b9a2707:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/student/course-conversation.ts` | DIVERGED | `1279b68fbb9962d91b2de5d5205b894389937a93:100644` | `d89166729d0537744847b4855cb1bf4ce109cb7d:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/student/problem-solving.ts` | DIVERGED | `d9f863079f70f589393a990d8447f0d5c420d7a6:100644` | `25d5e5db6277c8ba6da94760b17e69a32aa0e673:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/student/progress-overview.ts` | DIVERGED | `5ce941e5e2cc1426e24ce6218d7a2c033c7d4470:100644` | `58201d76caae1eb5c9d80e62115daf26146e6236:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/student/service-order-messages.ts` | DIVERGED | `22a3136c8e7eeb223ce2efd03412958f322059fc:100644` | `bd02cb2d817dd29425563a5abe570e061cebf188:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/student/service-orders.ts` | DIVERGED | `06975dd52369743c346f5eeadfb684e6a7dff6b7:100644` | `f7f2cfa8212df27da2f0de8dfa956fe25fae7e03:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `src/server/support/attachments.ts` | EXACT | `2257fddb660530f5a33c97f27fa14230c3553084:100644` | `2257fddb660530f5a33c97f27fa14230c3553084:100644` | Identical path |
| `tests/e2e/android-download.spec.ts` | DIVERGED | `c81ac1f6fce6dd20102e462c831229c81db72cbe:100644` | `129ca18755aed15f6b836da7b2b524468ad7b1d3:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `tests/e2e/course-supervision-db.spec.ts` | DIVERGED | `d0ca23b68bc1dfa6b6f97513ce1a4da4e5c95efb:100644` | `df9118c82859dd49f96e629cc2321dc4d90afc98:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `tests/e2e/course-team-communications-db.spec.ts` | DIVERGED | `c008fb44dc04ecd2cd4779038b5b5b0c21bcc3d5:100644` | `fac87b93ad80efaf654cfb8f7973733f03bd094e:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `tests/e2e/home.spec.ts` | DIVERGED | `3e55e72ecc44c9aeff89b3b2189f2c10b9feca6f:100644` | `dbf6f8c87726a8c5df928fe2f700cb34756a4117:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `tests/e2e/institute-service-orders-db.spec.ts` | DIVERGED | `04c8147b37b052893f7ce1ff29a1a9b67a51a558:100644` | `24a4955c80d1b2c856aa4e9cdfefafd5aee2a1a1:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `tests/e2e/student-demo-figma.spec.ts` | DIVERGED | `008b870d7b371eeac690c7f187bf87864c99c152:100644` | `d5eb9ef74b90b35d3b118a9e23a47ee08e78b58e:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `tests/e2e/student-learning-assessment-db.spec.ts` | DIVERGED | `493491e60eb6ad98070f86d42b02bc5e56e1adbd:100644` | `d6da35bcd3d8bec26860e376437a6dcca1fd892c:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `tests/e2e/student-private-media-db.spec.ts` | DIVERGED | `dca4c81d40148d5b69395af663d6b00143e6f4d9:100644` | `be64ae55b10b4456ab9df3c57c3ca8f84db910fd:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |
| `tests/e2e/technical-support-db.spec.ts` | DIVERGED | `d71f02614a036fcf42c4c8a281c1f71d27b0ffdb:100644` | `6a02fe6e2d64952d2381f09265c00038347b305f:100644` | REVIEW_REQUIRED: inspect combined delta and existing tests. |

## PR #45 — divergent paths

- `.github/workflows/ci.yml`: DIVERGED; source `48d4b321eb43273e216944e1a1b212f876c2af2d:100644`, target `764b0bbf7818ce538b9cea8927e18e2035b3689f:100644`.
- `docs/implementation/student-synthetic-pwa-preview.md`: DIVERGED; source `a2e3a225773ca387857d600c8f39f3e598594096:100644`, target `113d78a569a483df50405359fc58997370103a58:100644`.
- `drizzle/meta/_journal.json`: DIVERGED; source `561ffef44a43ec1776550b58dc64b9c05e334b4c:100644`, target `59db6e219b8327666363eb753ecc240d121b8904:100644`.
- `package.json`: DIVERGED; source `ed9ad828d08f9216db7ef9a161ab01cb3e8567b0:100644`, target `df5852ebecb95ca1501657316f8ba6c57c71113d:100644`.
- `src/app/institute/service-orders/page.tsx`: DIVERGED; source `f01d8a897d763e2ac3b5e0655c545a166bb3c9b5:100644`, target `141963aeff5e17300c7c1315379311f1a294cdc6:100644`.
- `src/app/student/courses/page.tsx`: DIVERGED; source `12c2749f6797d3f461d58c8df80508e9dfc984f7:100644`, target `dff3ed83463efd03c35c4f858f8637343bec55d9:100644`.
- `src/app/student/services/orders/page.tsx`: DIVERGED; source `3c4e652d75aa73a4b7da01f9d5dbe9dc10692257:100644`, target `ed5f7b6d5773677eb4d18c4b2187b71b9b232fea:100644`.
- `src/components/institute/institute-shell.tsx`: DIVERGED; source `35cca5d62bc50426075c0f1b76dcb3bd143ce27a:100644`, target `c6df6dd4d354c017a8e21e4f0267eb0780f4dfa5:100644`.
- `src/db/schema.ts`: DIVERGED; source `07e6af37e954c06a303f498472dd21c562e57d89:100644`, target `a7c242250a5d884ab46d586af3bc5e2c03ed5076:100644`.
- `src/server/admin/audit.ts`: DIVERGED; source `329aef7f8068d60e0b69d793e66a42d8dbe600a2:100644`, target `5aea346192c974ec955777541c9b868dfbc9461f:100644`.
- `src/server/assessments/exam-management.ts`: DIVERGED; source `dcabf270cbdd9baac0a0f24b63063869ab04f67c:100644`, target `db2ab38595df2452a9c20c887c46c2f54ed2357e:100644`.
- `src/server/student/service-orders.ts`: DIVERGED; source `835a65fa55cba9254397d31f0dd275c15c4a4442:100644`, target `f7f2cfa8212df27da2f0de8dfa956fe25fae7e03:100644`.
- `src/server/support/tickets.ts`: DIVERGED; source `5e45a25e9e2f966bcbddcb931094825278749036:100644`, target `092b2d69970daba8115c7c75a679985ca1b8f8a1:100644`.
- `tests/e2e/course-supervision-db.spec.ts`: DIVERGED; source `9e5f824aca53be63fa2335e1585e0b0721fb9d3f:100644`, target `df9118c82859dd49f96e629cc2321dc4d90afc98:100644`.
- `tests/e2e/student-demo.spec.ts`: DIVERGED; source `3e18cd89aad238b3ff7fc7c93727aee987982606:100644`, target `b56b2ce71359d2852a62e846e278c88415f339f3:100644`.

## Next gate

1. Review remaining actual runtime deltas first: service-call room/consent refresh, support thread, student notifications, exam attempt and phone-change flows, problem-solving form and error/loading states. Check authorization, state transitions and ambiguous mutation acknowledgments rather than copying UX blindly.
2. Reconcile visual and packaging differences against current approved public/demo design. Keep APK publication policy as owner decision and legacy manual publication target as release-only review item.
3. Review all divergent paths and prior staged decisions, run exact-head CI, then document final Code Review and only then consider retargeting/merge. Stage and production remain separate approvals.

This inventory covers the ten open draft PRs in the consolidation scope, not the earlier closed-unmerged PRs #2–23; those have not been independently reviewed here. Source branches remain untouched.


## Visual asset reconciliation — repository baseline 5197cc8

The following dispositions concern current references and asset availability, not
pixel equivalence or final design approval. The source #44 paths are absent from
the unified target; do not copy alternate files just to increase blob parity.

| Source #44 asset | Existing target reference | Disposition |
|---|---|---|
| public/app-icons/dena-student-alternate-512.png | public/app-icons/dena-student-192.png and dena-student-512.png | Preserve exact shared #44 icons and scoped demo manifest; alternate artwork not selected. |
| public/figma/website/elite-club-network.png | public/figma/dena-home/elite-network.svg | Retain current Figma 59:5 homepage reference. |
| public/figma/website/role-dena.svg | public/figma/dena-home/dena-symbol.svg | Retain current ecosystem hub asset. |
| public/figma/website/role-institute.svg | public/figma/dena-home/role-institute.svg | Retain current role asset. |
| public/figma/website/role-organizations.svg | public/figma/dena-home/role-organization.svg | Retain current role asset. |
| public/figma/website/role-provider.svg | public/figma/dena-home/role-provider.svg | Retain current role asset. |
| public/figma/website/role-student.svg | public/figma/dena-home/role-student.svg | Retain current role asset. |
| public/images/dena-course-chemistry.png | public/figma/dena-home/chemistry-tenth.jpg | Retain homepage reference. |
| public/images/dena-course-math.png | public/figma/dena-home/math-tenth.jpg | Retain homepage reference. |
| public/images/dena-course-physics.png | public/figma/dena-home/physics-tenth.jpg | Retain homepage reference. |

The catalog intentionally retains its existing six-subject illustrated sprite
(public/course-covers/dena-course-art.svg), with its own Figma 134:37 geometry
tests. Homepage imagery and catalog sprite are not interchangeable. Browser
regressions now additionally verify that the role and hub SVGs and catalog
sprite decode, and the scoped public PWA icons decode at their declared sizes.
The new tests must pass exact-head CI before acceptance. No runtime design,
APK distribution policy, demo scope or operational data contract is changed.
Direct comparison to the approved Figma frames and final visual acceptance
remain open; these checks are not a substitute for screenshot review.

## Institute support and notification presentation reconciliation

Ported the source #44 panel header, grouped tabs, bordered notification list and support list visual hierarchy onto the unified authenticated routes. Kept strict query validation, requester-only notification scope, server-side search/status filtering, distinct real statuses, pagination, SLA display and per-item/bulk read operations. No system notification tab without a real source. The institute navigation now exposes support on mobile as well as desktop, with active route indication and scrollable desktop menu. Account link text does not claim to log out. Browser regression extends the existing real PostgreSQL support flow to cover mobile navigation, active notification filter and viewport overflow. This is source-code presentation reconciliation, not direct Figma screenshot acceptance; exact-head CI remains required.

## Institute dashboard, courses, sessions and students presentation reconciliation

Preserved the dashboard's truthful scoped 20-course statistics and demo redirect. Restored source #44 dashboard search through the existing authorized course list GET filter. Reconciled the four operational page headers and panel hierarchy, responsive search forms and session rows; retained course review details and student enrollment-level table. The #44 create-course route, fabricated aggregate fields, client-side filtering of partial pages and unsupported session mutations were not imported. Existing server scopes, status vocabulary, cursor pagination and detail links remain unchanged. Added authenticated browser coverage for dashboard search and narrow viewport overflow. Direct Figma comparison remains open and exact-head CI is required.

## Institute team directory, question bank and exam presentation reconciliation

Reconciled the shared teacher/supporter directory and the question-bank/exam list headers and panel hierarchy to the source #44 visual structure. The directory uses mobile assignment cards and retains the desktop table, exact assignment identity, authorized links, real enrollment counts and server-side filtering/pagination. No unsupported supporter-opportunity route, inferred personal statistics, or new business actions are introduced. The existing real question create/edit and exam create/status/report paths remain unchanged, including coordinated Dena exams as read-only. Extended authenticated narrow-viewport regression for all four routes. Source-code comparison is not direct Figma screenshot acceptance; exact-head CI remains required.

## Institute services, growth and membership presentation reconciliation

Service catalog was already source-identical before this step; its presentation is harmonized with the unified institute panel, not replaced by a source copy. Service orders retain the unified refund review, no-show handling, consent and paid-call controls. Learning retains the exact enrollment selector, recorded activities and scoped readiness metrics; unsupported decline/recovery stages from #44 are not introduced. Clarified the readiness description to distinguish selected enrollment activity from learning outcomes. Membership directory remains read-only, scoped and server-filtered. The four pages now share the panel header, responsive layout and account link. Extended authenticated narrow-viewport regression for these routes. No financial, access or growth policy changed; direct Figma screenshot acceptance and exact-head CI remain open.

## Institute detail and form presentation reconciliation

Aligned course, session, instructor assignment, coordinated exam detail and exam edit presentation to the institute panel; also harmonized existing authorized question, exam and service creation/edit wrappers. Kept course title and exact resource identity, supervision state, AI media permissions, team policy controls, read-only media boundaries, exact teacher assignment, national exam read-only restriction and existing form components. Added mobile browser coverage for the course detail and three creation routes. The shared exam report is intentionally unchanged to avoid cross-role visual regression. No new mutation or role granted. Direct Figma comparison and exact-head CI remain pending.

## Institute management and governance page presentation reconciliation

Five routes (collaborations, educators, profile, assessments and providers) were byte-identical to source #44 before this step; the provider-contracts route did not exist in that source. Harmonized all six with the current institute panel header and responsive layout, retaining real queue components, independent review requirements, scoped read models, separate financial contract authorization and activation, profile read-only behavior, and both assessment pagination flows. Existing forms, server calls and decisions remain unchanged. Authenticated mobile viewport regression now covers these six routes. No authority or policy added. This is presentation consistency work, not direct Figma screenshot acceptance. Exact-head CI is required.

## Institute remaining specialist detail wrappers and student shared shell

Aligned the independent practice review, learning assessment review and enrollment detail presentation with the institute panel. Preserved exact resource scope, review decisions, private data exclusions, enrollment-level activity and no inferred learning outcomes. Shared exam report remains unchanged; institute demo remains separate. Student shared shell already retained separate public synthetic, session synthetic and real routes relative to source #44. Fixed the service bottom-navigation breakpoint gap at 768–1023px, retained bottom content clearance on tablets, and allowed the desktop menu to scroll independently. Added tablet browser regression using the existing synthetic service view. No new student operations or permissions introduced. Exact-head CI and direct Figma comparison remain pending.

### CI correction — student tablet navigation

Foundation run 48308958894 failed only the newly added tablet browser test (62 other browser tests passed; the course, auth, operations and Android jobs passed). The public synthetic service center renders StudentShell with its default student navigation, not mobileNav="service". Its order view is local component state rather than a separate public demo orders route. The regression now asserts the real default navigation, scoped links, content clearance, overflow and desktop active service link. The service-specific breakpoint code is retained, but this test does not exercise that alternate variant and is not evidence of its browser acceptance. No route or runtime behavior is changed in this correction. Exact-head CI is required.

## Student operational home, course list, course detail and player presentation

Compared the operational routes to source #44 and the public synthetic home presentation. Adopted the existing synthetic gradient hero treatment without synthetic statistics or actions. Compact course filters and card layout preserve the existing server data and real registration controls; course list was source-identical before this step. Course detail preserves entitlement rechecks, scoped video summaries and the exact practice query, and groups its existing assessments navigation in the section header. The player retains feature gating, authorized asset selection, keyed note editors, self-reported marks and all media restrictions. Adjusted responsive player cards, long titles and controls without changing state or request logic. Added authenticated mobile layout and authorized video source regression across the four routes. The alternate service navigation variant remains unverified. Exact-head CI and direct Figma screenshot acceptance remain pending.

## Student assessments, growth, progress and tutor presentation

Compared the four operational pages to the existing source reference. Progress and tutor were identical before this step. Harmonized filter controls, responsive cards, chart sizing, semantic heading hierarchy and overview grids; retained all current course/status filtering, attempt-based growth and its limitations, bounded accessible course data, real self-reported marks, and the tutor's existing limited internal retrieval, consent and exam restrictions. No learning algorithm, AI state, scores, claims or authorization changed. Extended authenticated 375px browser regression across the four routes. Exact-head CI and direct Figma screenshot acceptance remain pending.

## Student services and authorized conversation presentation

Restored the source #44 service-specific bottom navigation on operational catalog and order list and applied it to the authorized student conversation, retaining the existing detail and consent variant. Unified responsive cards without importing synthetic order statistics, simulated sessions or payment claims. Existing scoped read models, guardian confirmation, order pricing, refunds, no-show history, LiveKit controls, quota accounting, role-specific message authorization and attachment fail-closed behavior are unchanged. Added authenticated browser checks for the actual alternate service navigation at 375 and 900px across catalog, service detail, order list, order detail, pending consent and paid conversation. Existing mutation tests retained. This closes the missing alternate-variant test coverage in code; actual acceptance awaits exact-head CI. Direct Figma comparison remains pending.

## Student course team communications and problem-solving presentation

Compared five operational routes to source #44. Harmonized conversation list, member cards, message navigation, request and session detail responsive layouts. Retained exact course/assignment authorization, bounded conversation histories, supporter-specific request enablement, actual request/session states and private contact exclusions. Teacher direct messaging remains unsupported; no online attendance or video meeting is inferred from problem-solving scheduling. Preserved variable-height request content rather than restoring source fixed-height cards. Added authenticated mobile layout assertions to existing browser message, session request and session tracking flows. Dates now explicitly use Tehran timezone in team request/session history. Exact-head CI and direct Figma comparison remain pending.

## Student account, notifications, privacy and technical support presentation

Compared five operational areas with source #44. Added real profile shortcuts to support and notifications; aligned profile, verified-phone change form, support notifications and private note controls without altering authentication, OTP, consent or deletion logic. Applied StudentShell to authenticated student support listing and non-operator student ticket detail only; public support, other account roles and operator detail retain their existing layouts and authorization. Preserved ticket creation, SLA, scoped notification read, attachment and reply controls. Added authenticated mobile layout assertions for profile, notifications, privacy, student ticket list/detail and retained operator browser lifecycle. Phone change uses existing OTP contract tests; no new verified-phone browser flow was added. Direct Figma comparison and exact-head CI remain pending.

## Student elite club boundary and remaining exam views

Reviewed authenticated elite club landing and compatibility paths, scheduled exam detail and attempt. Harmonized responsive introduction and unavailable-state cards; the operational club remains introduction-only, no membership/eligibility inference, no forms or mutations, with separate synthetic preview. Existing allowed legacy paths and 404 boundaries are unchanged. Exam detail and attempt layouts now use subordinate headings, mobile spacing, wrapping and a timer offset below the student shell header; no examination state, scoring, answer storage, attempt limits or authorization changed. Extended authenticated browser assertions to club entry/registration introduction and real exam detail/attempt/result at 375px. Student operational route presentation packages now cover the enumerated account, learning, service, team, exam and club areas. This is repository-level presentation reconciliation, not final independent review or Figma pixel acceptance. Direct Figma comparison, real infrastructure verification, full cross-role review and exact-head CI remain pending.

## Provider operational workspace presentation

Reviewed provider shell, ten primary routes and five detail/authoring routes. Preserved the newer provider dashboard, server-side search, per-course supervision, contact/identity workflow, collaboration events, compensation drafts, revenue and services read models rather than replacing them with older preview implementations. Harmonized responsive page widths, cards, navigation and form presentation only. Added real authenticated provider mobile route and navigation assertions to the existing supervision browser workflow. No financial, publication, collaboration or authorization policy changed. Exact-head CI and direct Figma comparison remain pending.

## Independent educator workspace presentation

All four operational routes and their dedicated workspace matched source #44 before this package. Aligned account back navigation, responsive page/card widths, long text and form presentation with the integrated provider workspace without granting provider role or changing affiliation, per-course supervision, authoring, media quarantine, multipart planning or publication rules. Existing shared provider authoring components unchanged. Added mobile overflow assertions to existing authenticated affiliation and assessment-authoring browser flows; practice and multipart pages retain existing functional coverage, with no new browser layout test for them. Exact-head CI and direct Figma comparison remain pending.

## Organization and benefactor workspace presentation

Reviewed 28 operational routes and shared presentation components. Both dashboards and shells were identical to source #45 before this package. Preserved aggregate-only organization snapshot, tenant-scoped roster, consent and API key controls, scoped reports, benefactor identity/report boundaries, existing unavailable report states, support workflows and role checks. Harmonized responsive shells, page spacing, student registration forms, scrollable tables and shared report layouts; added account navigation and existing sign-out action to organization shell. Extended authenticated organization and benefactor browser flows with mobile navigation and overflow checks. No report query, privacy policy, financial or consent contract changed. Direct Figma comparison and exact-head CI remain pending.

## Central administration workspace presentation

Reviewed 23 administration routes, including twelve shared read-only directories, dashboard, audit, role and collaboration decision queues, service accounting, question bank, exams, settings and support. Dashboard, shell, directory, settings and accounting matched source #45 before this package. Harmonized responsive shell, navigation, common directory and guarded form layouts. Preserved masked projections, role scope, support-specific operator permission, human decision evidence, financial read models, pagination and exam authorization. Shared exam report implementation retained. Added authenticated mobile browser coverage for the admin directory routes and primary management screens, including absence of operator support navigation for a non-operator admin. Existing operator support tests retained. No backend or business contract changed. Direct Figma comparison and exact-head CI remain pending.
