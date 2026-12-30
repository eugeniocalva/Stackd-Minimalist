#!/bin/bash
# Puts the built Mac app into an .xcarchive, the form Xcode signs for the
# store from (PRD 1.7.0 §18, phase I2):
#   scripts/mac/archive.sh APP ARCHIVE TEAM_ID
set -euo pipefail
APP="$1"; ARCHIVE="$2"; TEAM="$3"
FILE="$(basename "$APP")"
rm -rf "$ARCHIVE"
mkdir -p "$ARCHIVE/Products/Applications" "$ARCHIVE/dSYMs"
ditto "$APP" "$ARCHIVE/Products/Applications/$FILE"
of() { plutil -extract "$1" raw -o - "$APP/Contents/Info.plist"; }
I="$ARCHIVE/Info.plist"
plutil -create xml1 "$I"
plutil -insert ArchiveVersion -integer 2 "$I"
plutil -insert CreationDate -date "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$I"
plutil -insert Name -string "${FILE%.app}" "$I"
plutil -insert SchemeName -string "${FILE%.app}" "$I"
plutil -insert ApplicationProperties -dictionary "$I"
plutil -insert ApplicationProperties.ApplicationPath -string "Applications/$FILE" "$I"
plutil -insert ApplicationProperties.Architectures -json '["arm64"]' "$I"
plutil -insert ApplicationProperties.CFBundleIdentifier -string "$(of CFBundleIdentifier)" "$I"
plutil -insert ApplicationProperties.CFBundleShortVersionString -string "$(of CFBundleShortVersionString)" "$I"
plutil -insert ApplicationProperties.CFBundleVersion -string "$(of CFBundleVersion)" "$I"
plutil -insert ApplicationProperties.SigningIdentity -string "" "$I"
plutil -insert ApplicationProperties.Team -string "$TEAM" "$I"
plutil -p "$I"
