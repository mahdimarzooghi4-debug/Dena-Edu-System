#!/usr/bin/env bash
# CI-only disposable fixture. Never points at Render, sends SMS, or uploads an APK.
set -euo pipefail
fixture="$(mktemp -d)"
debug=android-student/app/src/debug
test ! -e "$debug"
pid=
cleanup() {
  adb shell settings put global http_proxy :0 >/dev/null 2>&1 || true
  adb forward --remove tcp:9222 >/dev/null 2>&1 || true
  test -z "$pid" || kill "$pid" 2>/dev/null || true
  rm -rf "$fixture" "$debug" android-student/app/build/outputs/apk/debug
}
trap cleanup EXIT
mkdir -p "$debug/res/xml" "$debug/res/raw"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=student.example.test' \
  -addext 'subjectAltName=DNS:student.example.test' -keyout "$fixture/key" -out "$debug/res/raw/ci_ca.pem" 2>/dev/null
cat >"$debug/AndroidManifest.xml" <<'XML'
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:networkSecurityConfig="@xml/ci_trust" />
</manifest>
XML
cat >"$debug/res/xml/ci_trust.xml" <<'XML'
<network-security-config>
  <debug-overrides><trust-anchors><certificates src="@raw/ci_ca" /></trust-anchors></debug-overrides>
</network-security-config>
XML
python3 android-student/scripts/serve-private-https.py "$debug/res/raw/ci_ca.pem" "$fixture/key" &
pid=$!
gradle -p android-student --no-daemon -PdenaStudentUrl=https://student.example.test/student assembleDebug
adb shell settings put global http_proxy 10.0.2.2:18888
timeout 180 adb install --no-streaming -r android-student/app/build/outputs/apk/debug/app-debug.apk
package=ir.dena.student.debug
adb shell am start -S -W -n "$package/ir.dena.student.MainActivity"
for attempt in $(seq 1 30); do
  device_pid="$(adb shell pidof "$package" | tr -d '\r' || true)"
  if [[ "$device_pid" =~ ^[0-9]+$ ]]; then
    adb forward tcp:9222 "localabstract:webview_devtools_remote_$device_pid" >/dev/null
    if curl --max-time 2 --silent --fail http://127.0.0.1:9222/json/list >/dev/null 2>&1; then
      node android-student/scripts/assert-private-webview.mjs
      exit
    fi
  fi
  sleep 2
done
echo 'Android WebView debugging endpoint never became ready' >&2
exit 1
