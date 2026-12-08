# Video consultation and Android reconciliation

Verified target: PR #103, `2ae8d7b75854bd4416072761e5aee5780704b0cf`, main `9cfe1b095484440fabd2ebb7268bf78f612c2656` (0 behind).
CI 48064001761 (Foundation and all three PostgreSQL/Auth jobs) and 48064001768 (Android Debug): SUCCESS.

## PR #56 — synthetic video consultation

Source `f996e6d9ffd776e5f8aa48e39f59c95e3a919aa1`.

* Exact Git blob equality: src/app/student-demo/video-consultation/page.tsx and src/components/student-demo/video-consultation-demo.tsx.
* Adapted: src/components/student-demo/service-center.tsx retains target service center and adds the demo navigation, with a warning that no real call, camera access or payment is involved.
* Adapted: tests/e2e/student-demo-figma.spec.ts covers the source interactive flow, explicit end confirmation/cancellation, audio-only preview, reload reset, no media DOM elements or capture requests, no API requests or non-GET requests. The PWA scope/cache/offline tests are retained. The successful Foundation run includes these browser tests.
* All four source paths accounted for. No real LiveKit token, payment, camera/microphone or operational record is introduced by this demo.

## PRs #46 and #55 — Android

Sources `36f60efdcd6e25aa0e4d7c058d3d4a0bbca1f832` and `1cecf1e3ae992b9b855beff1cc0fe35263e5531e`.
Compared the complete, non-truncated Git trees against #46 base `91aca2e843af8100ef983ec8142385757042420f`: all 25 changed paths were exact at #55. At target, 24 remain exact (23 Android native files and tests/e2e/student-demo.spec.ts). The remaining .github/workflows/android-student.yml differs only by five additional pull_request path filters for download routes, download contract, public downloads, browser test, and documentation.

Android Debug 48064001768: JVM tests, fail-closed debug APK, showcase build, APK artifact, hosted demo reachability, API 28 emulator, API 35 emulator, screenshots and checksum steps succeeded. GitHub pre-release publication skipped. The emulator tests use the existing hosted synthetic showcase, not a deployment of this integrated commit. No real-device or Stage acceptance is inferred.

## Remaining release boundaries

* Preserve existing public download binary and main policy; #44's private-assets location and DENA_PUBLIC_ANDROID_APK_ENABLED policy remain an explicit owner decision, documented in android-app-download-site.md. This is not a binary version conflict.
* The existing manual publication step references github.event.pull_request.head.sha even though it runs on workflow_dispatch; that release-only path was not exercised and must be reviewed before any authorized publication. Do not execute it now.
* No release, live branch mutation, deployment, merge or production acceptance. The remaining cross-branch reconciliation and final code review are separate gates.
