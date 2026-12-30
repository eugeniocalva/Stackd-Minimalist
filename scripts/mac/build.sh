#!/bin/bash
# Builds Stack'd Minimalist for Macs with an Apple chip and checks the result
# (PRD 1.7.0 §18, phase I2). Runs on GitHub's Macs, from desktop.yml:
#   scripts/mac/build.sh BUILD_NUMBER OUT_DIR
#
# The app is signed "ad hoc" with its real entitlements: enough to start it in
# the sandbox on the machine that built it, and it carries them to the store
# signature. Only Xcode's export gives it that one (desktop.yml, mac-store).
set -euo pipefail
BUILD="$1"; OUT="$2"
NAME="Stack'd Minimalist"
TARGET=aarch64-apple-darwin
ENTITLEMENTS=desktop/mac/entitlements.plist

npm run desktop -- --target "$TARGET" --no-sign --config "{\"bundle\":{\"macOS\":{\"bundleVersion\":\"$BUILD\"}}}"

APP="$OUT/$NAME.app"
mkdir -p "$OUT"
rm -rf "$APP"
ditto "desktop/target/$TARGET/release/bundle/macos/$NAME.app" "$APP"

# What Xcode writes into every app and Tauri does not: which Xcode and which
# macOS SDK made it. App Store Connect reads them.
P="$APP/Contents/Info.plist"
put() { plutil -replace "$1" -string "$2" "$P"; }
SDK="$(xcrun --sdk macosx --show-sdk-version)"
SDK_BUILD="$(xcrun --sdk macosx --show-sdk-build-version)"
XC="$(xcodebuild -version | awk 'NR==1 {print $2}')"
plutil -replace CFBundleSupportedPlatforms -json '["MacOSX"]' "$P"
put BuildMachineOSBuild "$(sw_vers -buildVersion)"
put DTCompiler com.apple.compilers.llvm.clang.1_0
put DTPlatformName macosx
put DTPlatformVersion "$SDK"
put DTPlatformBuild "$SDK_BUILD"
put DTSDKName "macosx$SDK"
put DTSDKBuild "$SDK_BUILD"
put DTXcode "$(echo "$XC" | awk -F. '{printf "%02d%d%d", $1, $2, $3}')"
put DTXcodeBuild "$(xcodebuild -version | awk 'NR==2 {print $3}')"

codesign --force --sign - --entitlements "$ENTITLEMENTS" "$APP"

# ── is it what was asked for? ──
bad=0
want() { if [ "$2" = "$3" ]; then echo "ok    $1: $2"; else echo "::error::$1 is '$2', not '$3'"; bad=1; fi; }
has() { plutil -extract "$1" raw -o - "$P" 2>/dev/null || echo absent; }
want "identifier" "$(has CFBundleIdentifier)" com.eugeniocalva.stackd
want "version" "$(has CFBundleShortVersionString)" "$(sed -n "s/^const VERSION = 'stackd-v\([0-9.]*\)';.*/\1/p" sw.js)"
want "build" "$(has CFBundleVersion)" "$BUILD"
want "name" "$(has CFBundleName)" "$NAME"
want "oldest macOS" "$(has LSMinimumSystemVersion)" 13.0
want "category" "$(has LSApplicationCategoryType)" public.app-category.productivity
want "export question" "$(has ITSAppUsesNonExemptEncryption)" false
for k in NSMicrophoneUsageDescription NSSpeechRecognitionUsageDescription; do
  [ "$(has $k)" != absent ] && echo "ok    $k" || { echo "::error::$k is missing: macOS would close the app"; bad=1; }
done
BIN="$APP/Contents/MacOS/$(has CFBundleExecutable)"
want "chips" "$(lipo -archs "$BIN")" arm64
want "oldest macOS in the program" "$(vtool -show-build "$BIN" | awk '/minos/ {print $2; exit}')" 13.0
codesign --verify --strict "$APP" && echo "ok    signature holds together"
want "sandbox" "$(codesign -d --entitlements - --xml "$APP" 2>/dev/null | plutil -extract 'com\.apple\.security\.app-sandbox' raw -o - - 2>/dev/null)" true
[ -s "$APP/Contents/Resources/icon.icns" ] && echo "ok    icon" || { echo "::error::no icon"; bad=1; }
du -sh "$APP" | cut -f1
exit $bad
