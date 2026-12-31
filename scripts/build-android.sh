#!/usr/bin/env bash
# Builds the web app for the phone, syncs it into android/ and produces one of:
#   ilm-safar-debug.apk     bash scripts/build-android.sh           (install on a phone for testing)
#   ilm-safar-release.aab   bash scripts/build-android.sh release   (upload to Google Play; needs your signing key)
# Needs JDK 21 and the Android SDK (Android Studio installs both).
set -euo pipefail
cd "$(dirname "$0")/.."
MODE="${1:-debug}"
KEYPROPS="${ILM_KEYSTORE_PROPERTIES:-$HOME/.config/ilm-safar/keystore.properties}"
if [[ "$MODE" == release && ! -f "$KEYPROPS" ]]; then
  echo "No signing key settings at $KEYPROPS. See README \"Play Store release\" to create your upload key."; exit 1
fi

if [[ -z "${JAVA_HOME:-}" ]]; then
  for c in "$HOME/tools/jdk-21" "$HOME/android-studio/jbr" /opt/android-studio/jbr /snap/android-studio/current/jbr /usr/lib/jvm/java-21-openjdk-amd64; do
    [[ -x "$c/bin/javac" ]] && export JAVA_HOME="$c" && break
  done
fi
[[ -n "${JAVA_HOME:-}" ]] || { echo "JDK 21 not found: install Android Studio or set JAVA_HOME"; exit 1; }
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
[[ -d "$ANDROID_HOME" ]] || { echo "Android SDK not found at $ANDROID_HOME: set ANDROID_HOME"; exit 1; }
[[ -f android/local.properties ]] || echo "sdk.dir=$ANDROID_HOME" > android/local.properties

# The app pulls new questions from GitHub Pages and talks to the Cloudflare API.
export VITE_CONTENT_URL="${VITE_CONTENT_URL:-https://mateen47.github.io/ilm-safar/content/}"
export VITE_API_URL="${VITE_API_URL:-https://ilm-safar-api.mateen47.workers.dev}"
npm run build
npx cap sync android

if [[ "$MODE" == release ]]; then
  (cd android && chmod +x gradlew && ./gradlew bundleRelease --console=plain -q)
  cp android/app/build/outputs/bundle/release/app-release.aab ilm-safar-release.aab
  OUT=ilm-safar-release.aab
else
  (cd android && chmod +x gradlew && ./gradlew assembleDebug --console=plain -q)
  cp android/app/build/outputs/apk/debug/app-debug.apk ilm-safar-debug.apk
  OUT=ilm-safar-debug.apk
fi
echo; echo "Built: $(pwd)/$OUT ($(du -h "$OUT" | cut -f1)), version $(node -p 'require("./package.json").version')"
