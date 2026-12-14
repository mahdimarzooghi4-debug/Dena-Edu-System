# Dena Student Android preview

This Android application is a small, first-party WebView host for the Dena Student V2 experience. The actual student screens are served by the Figma-aligned Dena student preview at `https://dena-student-demo.onrender.com/student-demo`.

## Launcher icon

The launcher uses the exact transparent PNG supplied by the owner on 2026-11-08 (`dena_user_mark.png`), without redrawing, recoloring, or altering the source image. Both standard and round Android adaptive icons reference the same padded bitmap foreground on the existing white background. The XML inset keeps the mark inside the adaptive icon safe area.

Version 0.1.4 contains this icon; earlier APK files keep their previous icon until rebuilt and reinstalled.

## Build

Debug builds without a configured URL intentionally show a configuration notice. The distributable preview must be built with an approved HTTPS student route:

```sh
gradle -p android-student assembleDebug -PdenaStudentUrl=https://dena-student-demo.onrender.com/student-demo
```

The app requires internet access. It uses synthetic preview data only; it is not a production account or payment app.

## Build for the approved server (not the preview)

- Confirm the chosen HTTPS DNS origin, valid certificate and ordinary **same-origin** authenticated web routes. Build the release using exactly `https://<approved-target-host>/student`; the host stays fixed in the APK. The old Render preview APK does not migrate itself.
- Store the organization’s retained Android signing keystore outside this checkout. Load `DENA_ANDROID_RELEASE_KEYSTORE`, `DENA_ANDROID_RELEASE_STORE_PASSWORD`, `DENA_ANDROID_RELEASE_KEY_ALIAS` and `DENA_ANDROID_RELEASE_KEY_PASSWORD` through the local secure build environment. Do not commit any signing material or put passwords in Gradle command arguments. Keep the same signing identity for updates.
- Run `gradle -p android-student -PdenaStudentUrl=https://<approved-target-host>/student assembleRelease` and verify the APK with SDK `apksigner verify --print-certs` before any separately approved distribution. The pull-request CI target fixture is signed temporarily, verified and deleted; it is not a distributable APK. The old Render-dependent preview emulator and artifact checks are manual only.
- A target browser test is still required: actual Android WebView over the intended network, login/OTP, course access, and same-origin assets and media. This release lane does not prove native camera/mic calls. Third-party login or assets cannot be treated as approved merely because they work in a separate browser.
