#!/bin/bash
# Is the exported package one the Mac App Store can take? (PRD 1.7.0 §18, I2)
#   scripts/mac/check-package.sh EXPORT_DIR TEAM_ID
set -euo pipefail
TEAM="$2"
PKG="$(find "$1" -maxdepth 1 -name '*.pkg' | head -n 1)"
[ -f "$PKG" ] || { echo "::error::no .pkg was exported"; ls -la "$1"; exit 1; }
bad=0
yes() { if [ "$2" = 0 ]; then echo "ok    $1"; else echo "::error::$1: no"; bad=1; fi; }
SIGNED="$(pkgutil --check-signature "$PKG" || true)"
echo "$SIGNED" | head -n 8
grep -qE "(3rd Party Mac Developer Installer|Mac Installer Distribution).*$TEAM" <<< "$SIGNED" && r=0 || r=1; yes "the package is signed with this team's installer certificate" $r
WORK="$(mktemp -d)"
pkgutil --expand-full "$PKG" "$WORK/pkg"
APP="$(find "$WORK/pkg" -name '*.app' -maxdepth 5 | head -n 1)"
[ -d "$APP" ] || { echo "::error::no app in the package"; exit 1; }
WHO="$(codesign -dvv "$APP" 2>&1)"
grep -E '^(Identifier|Authority|TeamIdentifier)=' <<< "$WHO"
grep -qE '^Authority=(Apple Distribution|3rd Party Mac Developer Application)' <<< "$WHO" && r=0 || r=1; yes "the app is signed with the distribution certificate" $r
codesign --verify --strict --deep "$APP" && r=0 || r=1; yes "the signature holds together" $r
[ -f "$APP/Contents/embedded.provisionprofile" ] && r=0 || r=1; yes "it carries its store profile" $r
RIGHTS="$WORK/rights.plist"
codesign -d --entitlements "$RIGHTS" --xml "$APP" 2>/dev/null
plutil -p "$RIGHTS"
for k in app-sandbox network.client device.audio-input files.user-selected.read-write; do
  [ "$(/usr/libexec/PlistBuddy -c "Print :com.apple.security.$k" "$RIGHTS" 2>/dev/null)" = true ] && r=0 || r=1; yes "allowed: $k" $r
done
[ "$(/usr/libexec/PlistBuddy -c 'Print :com.apple.application-identifier' "$RIGHTS" 2>/dev/null)" = "$TEAM.com.eugeniocalva.stackd" ] && r=0 || r=1; yes "it belongs to the iPhone app's page" $r
[ "$(/usr/libexec/PlistBuddy -c 'Print :com.apple.security.get-task-allow' "$RIGHTS" 2>/dev/null || echo absent)" != true ] && r=0 || r=1; yes "not a debug build" $r
echo "$(basename "$PKG"): $(du -h "$PKG" | cut -f1)"
exit $bad
