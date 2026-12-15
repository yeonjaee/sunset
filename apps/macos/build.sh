#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

mode=${1:-app}
case "$mode" in
  test|app|dmg|release) ;;
  *) echo "Usage: bash apps/macos/build.sh [test|app|dmg|release]" >&2; exit 2 ;;
esac
public=${SUNSET_PUBLIC:-0}
case "$public" in
  0) if [[ "$mode" == release && "${SUNSET_PRIVATE_SYNC:-0}" != 1 ]]; then
       echo "Choose a private or public release channel" >&2
       exit 2
     fi ;;
  1) if [[ "${SUNSET_PRIVATE_SYNC:-0}" != 0 || -n "${SUNSET_DATA_URL:-}" ]]; then
       echo "Public builds use the repository's public schedule" >&2
       exit 2
     fi
     if [[ "$mode" == release && ( -z "${SIGN_IDENTITY:-}" || -z "${NOTARY_PROFILE:-}" ) ]]; then
       echo "Public release requires a Developer ID Application identity and a notarytool Keychain profile" >&2
       exit 2
     fi ;;
  *) echo "SUNSET_PUBLIC must be 0 or 1" >&2; exit 2 ;;
esac
case "${SUNSET_PRIVATE_SYNC:-0}" in
  0) ;;
  1) if [[ -n "${SUNSET_DATA_URL:-}" ]]; then
       echo "Choose SUNSET_PRIVATE_SYNC or SUNSET_DATA_URL, not both" >&2
       exit 2
     fi ;;
  *) echo "SUNSET_PRIVATE_SYNC must be 0 or 1" >&2; exit 2 ;;
esac
agent=org.sunset-models.Sunset.sync.plist
plutil -lint Info.plist "$agent"
executable="$(plutil -extract CFBundleExecutable raw Info.plist)"
[[ "$(plutil -extract Label raw "$agent").plist" == "$agent" ]]
[[ "$(plutil -extract BundleProgram raw "$agent")" == "Contents/MacOS/$executable" ]]
[[ "$(plutil -extract ProgramArguments.0 raw "$agent")" == "$executable" ]]
[[ "$(plutil -extract ProgramArguments.1 raw "$agent")" == "--background-sync" ]]
[[ "$(plutil -extract StartCalendarInterval.Minute raw -expect integer "$agent")" == 30 ]]
mkdir -p .build/cache
src=../../data/sunset.json
flags=(-swift-version 5 -module-cache-path "$PWD/.build/cache" -sdk "$(xcrun --show-sdk-path)")
xcrun swiftc "${flags[@]}" Sources/Catalog.swift Sources/Localization.swift Sources/PrivateSync.swift Sources/BackgroundSync.swift \
  Sources/UpdateManifest.swift Sources/AppRelease.swift Sources/UpdateInstaller.swift Tests/UpdateManifestTests.swift Tests/main.swift -o .build/test
.build/test "$src"
if [[ "$mode" == test ]]; then
  for zone in Asia/Seoul America/Los_Angeles UTC; do TZ="$zone" .build/test; done
  xcrun swiftc "${flags[@]}" -target "$(uname -m)-apple-macos13" -typecheck Sources/*.swift
  exit
fi

out=.build
if [[ "$public" == 1 ]]; then out=.build/public; fi
app="$out/Sunset.app"
mkdir -p "$app"/Contents/{MacOS,Resources,Library/LaunchAgents} .build/Sunset.iconset
cp "$agent" "$app/Contents/Library/LaunchAgents/$agent"
cp "$src" "$app/Contents/Resources/sunset.json"
cp Info.plist "$app/Contents/Info.plist"
if [[ -n "${SUNSET_REPOSITORY:-}" ]]; then
  if [[ ! "$SUNSET_REPOSITORY" =~ ^[A-Za-z0-9_-]+/[A-Za-z0-9_-][A-Za-z0-9_.-]*$ ]]; then
    echo "SUNSET_REPOSITORY must be OWNER/REPO" >&2
    exit 2
  fi
  plutil -replace SunsetRepository -string "$SUNSET_REPOSITORY" "$app/Contents/Info.plist"
fi
if [[ "$public" == 1 ]]; then
  repo="$(plutil -extract SunsetRepository raw "$app/Contents/Info.plist")"
  plutil -insert SunsetPublicRelease -bool YES "$app/Contents/Info.plist"
  plutil -insert SunsetDataURL -string "https://raw.githubusercontent.com/$repo/main/data/sunset.json" "$app/Contents/Info.plist"
elif [[ "${SUNSET_PRIVATE_SYNC:-0}" == 1 ]]; then
  plutil -insert SunsetPrivateSync -bool YES "$app/Contents/Info.plist"
elif [[ -n "${SUNSET_DATA_URL:-}" ]]; then
  case "$SUNSET_DATA_URL" in https://*) ;; *) echo "SUNSET_DATA_URL must use HTTPS" >&2; exit 2 ;; esac
  plutil -insert SunsetDataURL -string "$SUNSET_DATA_URL" "$app/Contents/Info.plist"
fi
if [[ -n "${SUNSET_SPONSOR_URL:-}" ]]; then
  case "$SUNSET_SPONSOR_URL" in https://?*) ;; *) echo "SUNSET_SPONSOR_URL must use HTTPS" >&2; exit 2 ;; esac
  plutil -replace SunsetSponsorURL -string "$SUNSET_SPONSOR_URL" "$app/Contents/Info.plist"
fi
plutil -lint "$app/Contents/Info.plist"
xcrun swiftc "${flags[@]}" Tools/Icon.swift -o .build/icon
.build/icon .build/Sunset.iconset
iconutil -c icns .build/Sunset.iconset -o "$app/Contents/Resources/Sunset.icns"

for arch in arm64 x86_64; do
  xcrun swiftc "${flags[@]}" -O -whole-module-optimization -target "$arch-apple-macos13" -module-name SunsetCalendar Sources/*.swift -o ".build/$arch"
done
xcrun lipo -create .build/arm64 .build/x86_64 -output "$app/Contents/MacOS/Sunset"
[[ -x "$app/$(plutil -extract BundleProgram raw "$app/Contents/Library/LaunchAgents/$agent")" ]]
archs="$(xcrun lipo -archs "$app/Contents/MacOS/Sunset")"
echo "Architectures: $archs"
[[ "$archs" == *arm64* && "$archs" == *x86_64* ]] || exit 1
sign=(-s -)
if [[ -n "${SIGN_IDENTITY:-}" ]]; then sign=(-s "$SIGN_IDENTITY" --timestamp --options runtime); fi
codesign --force "${sign[@]}" "$app"
codesign --verify --deep --strict "$app"
echo "$PWD/$app"
notarize() {
  xcrun notarytool submit "$1" --keychain-profile "$NOTARY_PROFILE" --wait
  xcrun stapler staple "$2"
  xcrun stapler validate "$2"
}
if [[ "$mode" == release ]]; then
  if [[ "$public" == 1 ]]; then
    codesign -dv --verbose=4 "$app" 2>&1 | grep '^Authority=Developer ID Application:'
    ditto -c -k --keepParent "$app" "$out/notary.zip"
    notarize "$out/notary.zip" "$app"
    spctl --assess --type execute "$app"
  fi
  xcrun swiftc "${flags[@]}" -parse-as-library Sources/UpdateManifest.swift Tools/SignUpdate.swift -o .build/sign-update
  ditto -c -k --keepParent "$app" "$out/Sunset.zip"
  .build/sign-update sign "$app" "$out/Sunset.zip" "$out/Sunset-update.json"
fi
if [[ "$mode" == dmg || "$mode" == release ]]; then
  stage="$(mktemp -d .build/volume.XXXXXX)"
  ditto "$app" "$stage/Sunset.app"
  ln -s /Applications "$stage/Applications"
  dmg="$out/Sunset.dmg"
  hdiutil create -ov -volname Sunset -fs HFS+ -srcfolder "$stage" -format UDZO "$dmg"
  if [[ -n "${SIGN_IDENTITY:-}" ]]; then codesign --force -s "$SIGN_IDENTITY" --timestamp "$dmg"; fi
  if [[ "$public" == 1 && "$mode" == release ]]; then
    notarize "$dmg" "$dmg"
    spctl --assess --type open --context context:primary-signature "$dmg"
  fi
  hdiutil verify "$dmg"
  shasum -a 256 "$dmg"
fi
