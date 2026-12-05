#!/usr/bin/env bash
# Builds a standalone release APK locally (no Expo account): JDK 17 + Android SDK in $HOME.
# Output: dist/rooots.apk (signed with the local debug key — fine for personal installs,
# not for the Play Store).
# APP_VARIANT=dev: builds dist/rooots-dev.apk instead, a separate app ("Rooots Dev", com.rooots.dev)
# that installs next to the prod one with its own data, and never overwrites dist/rooots.apk.
set -euo pipefail

# Keep the machine usable during the build: by default use 75% of the CPU cores, at low priority.
# BUILD_CORES=<n> sets the number of cores, BUILD_CORES=all removes the limit.
if [ -z "${BUILD_LIMITED:-}" ] && command -v taskset >/dev/null; then
  total=$(nproc)
  cores="${BUILD_CORES:-$((total * 3 / 4))}"
  if [ "$cores" != "all" ] && [ "$cores" -ge 1 ] && [ "$cores" -lt "$total" ]; then
    export BUILD_LIMITED=1
    exec nice -n 10 taskset -c "0-$((cores - 1))" bash "$0" "$@"
  fi
fi

cd "$(dirname "$0")/.."

export JAVA_HOME="${JAVA_HOME:-$HOME/.local/jdk-17}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export PATH="$JAVA_HOME/bin:$PATH"

# Version from git (see scripts/app-version.mjs): 1.2.0, then +1 per merge into main,
# and a versionCode that always grows, so each APK installs over the previous one.
read -r VERSION VERSION_CODE < <(node scripts/app-version.mjs)
echo "version: $VERSION (versionCode $VERSION_CODE)"

# prebuild rewrites the "android"/"ios" npm scripts: keep ours. app.json gets the versions
# for the whole build (restored on exit): Gradle embeds it, the Settings screen reads it there.
cp package.json package.json.bak
cp app.json app.json.bak
trap 'mv -f package.json.bak package.json 2>/dev/null || true; mv -f app.json.bak app.json 2>/dev/null || true' EXIT
node -e '
  const fs = require("fs");
  const app = JSON.parse(fs.readFileSync("app.json", "utf8"));
  app.expo.android.versionCode = Number(process.argv[1]);
  app.expo.version = process.argv[2];
  fs.writeFileSync("app.json", JSON.stringify(app, null, 2) + "\n");
' "$VERSION_CODE" "$VERSION"
# --clean: android/ may have been generated for the other variant (different application id).
CI=1 npx expo prebuild --platform android --no-install --clean
mv -f package.json.bak package.json
echo "sdk.dir=$ANDROID_HOME" > android/local.properties
# Always sign with the same key, whatever prebuild generates: Android only installs an update
# over an existing app (keeping its data) if the signature is identical. This is React Native's
# public debug key (no secret), the one the first APK was signed with.
cp scripts/android/signing.keystore android/app/debug.keystore
# Memory-friendly on a 16 GB laptop: one CPU architecture (all recent phones are arm64),
# few parallel workers and capped JVM heaps. Override with ARCHS / WORKERS if needed.
ARCHS="${ARCHS:-arm64-v8a}"
WORKERS="${WORKERS:-2}"
(cd android && ./gradlew assembleRelease --no-daemon --console=rich \
  --max-workers="$WORKERS" \
  -PreactNativeArchitectures="$ARCHS" \
  -Dorg.gradle.jvmargs="-Xmx2560m -XX:MaxMetaspaceSize=768m" \
  -Pkotlin.daemon.jvmargs="-Xmx1536m")

mkdir -p dist
if [ "${APP_VARIANT:-}" = "dev" ]; then
  # Side-by-side test build (com.rooots.dev): never touches the prod APK or its data.
  cp android/app/build/outputs/apk/release/app-release.apk dist/rooots-dev.apk
  echo "APK: dist/rooots-dev.apk"
else
  cp android/app/build/outputs/apk/release/app-release.apk dist/rooots.apk
  echo "$VERSION" > dist/version.txt
  echo "APK: dist/rooots.apk"
fi
