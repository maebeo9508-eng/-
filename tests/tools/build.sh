#!/bin/bash
# APK + PC 꾸러미 만들기:  bash tests/tools/build.sh [앱 이름표]
#   결과: .localtest/out/현장도면-<버전>.apk, 현장도면-PC-<버전>.zip
#   서명: android/keystore.properties + android/release.keystore (git에 없음 — 보관해 둔 것을 넣어야 예전 앱에 덮어 깔림)
#   앱 이름표를 주면(예: kr.hyeonjang.domyeon2) 예전 앱 옆에 따로 깔리는 APK가 됨 (서명 키를 잃었을 때)
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SDK=${ANDROID_HOME:-/opt/android-sdk}
OUT="$ROOT/.localtest/out"; mkdir -p "$OUT"
VER=$(grep -m1 "const APP_VERSION" "$ROOT/www/js/settings.js" | sed "s/.*'\(.*\)'.*/\1/")
APPID=${1:-}
cd "$ROOT" || exit 1
[ -f android/keystore.properties ] && [ -f android/release.keystore ] || echo "!! 서명 키가 없습니다 — 서명 없는 APK가 됩니다 (설치 안 됨)"
npx cap sync android > "$OUT/capsync.log" 2>&1 || { echo "cap sync 실패"; tail -5 "$OUT/capsync.log"; exit 1; }
(cd android && ANDROID_HOME=$SDK ./gradlew assembleRelease --no-daemon --max-workers=2 -q ${APPID:+-PhjdmAppId=$APPID} > "$OUT/gradle.log" 2>&1) || { echo "gradle 실패"; tail -30 "$OUT/gradle.log"; exit 1; }
APK=$(ls android/app/build/outputs/apk/release/*.apk | head -1)
"$SDK/build-tools/36.0.0/apksigner" verify --print-certs "$APK" 2>/dev/null | grep -i "SHA-256" | head -1
"$SDK/build-tools/36.0.0/aapt" dump badging "$APK" 2>/dev/null | grep -m1 "^package:"
NAME="현장도면-$VER${APPID:+-따로설치}.apk"
cp "$APK" "$OUT/$NAME"
python3 "$ROOT/tests/tools/make_pczip.py" "$VER" "$OUT"
ls -la "$OUT/$NAME" "$OUT/현장도면-PC-$VER.zip"
