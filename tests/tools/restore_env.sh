#!/bin/bash
# 빌드 환경 만들기 (새 컨테이너·새 PC): node_modules(Capacitor) + Android SDK (/opt/android-sdk — 다른 곳이면 SDK=… 로)
# 서명 키(android/release.keystore, android/keystore.properties)는 따로 보관한 것을 android/에 넣어야 함 (docs/CAPACITOR.md 4)
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
mkdir -p "$ROOT/.localtest"
cd "$ROOT" && npm ci --no-audit --no-fund > "$ROOT/.localtest/npmci.log" 2>&1; echo "npm ci exit $?"
SDK=${SDK:-/opt/android-sdk}
mkdir -p $SDK/dl && cd $SDK/dl
get() { [ -s "$1" ] || curl -sS -L --retry 4 --retry-delay 3 -m 900 -o "$1" "https://dl.google.com/android/repository/$1"; ls -la "$1"; }
get commandlinetools-linux-16111833_latest.zip
get build-tools_r36_linux.zip
get platform-36_r02.zip
get platform-tools_r37.0.3-linux.zip
rm -rf $SDK/cmdline-tools $SDK/build-tools $SDK/platforms $SDK/platform-tools
mkdir -p $SDK/cmdline-tools $SDK/build-tools $SDK/platforms
(cd $SDK/cmdline-tools && unzip -q $SDK/dl/commandlinetools-linux-16111833_latest.zip && mv cmdline-tools latest)
(cd $SDK/build-tools && unzip -q $SDK/dl/build-tools_r36_linux.zip && mv "$(ls | head -1)" 36.0.0)
(cd $SDK/platforms && unzip -q $SDK/dl/platform-36_r02.zip && [ -d android-36 ] || mv "$(ls | head -1)" android-36)
(cd $SDK && unzip -q $SDK/dl/platform-tools_r37.0.3-linux.zip)
# 라이선스 동의와 Gradle 플러그인이 찾는 build-tools 35 (없으면 빌드가 ‘licences have not been accepted’로 멈춤)
(yes | $SDK/cmdline-tools/latest/bin/sdkmanager --sdk_root=$SDK --licenses > /dev/null 2>&1) || true
$SDK/cmdline-tools/latest/bin/sdkmanager --sdk_root=$SDK "build-tools;35.0.0" > /dev/null 2>&1 || echo "build-tools 35 설치 실패 (sdkmanager)"
ls $SDK $SDK/build-tools $SDK/platforms $SDK/build-tools/36.0.0 | head -40
echo RESTORE-DONE
