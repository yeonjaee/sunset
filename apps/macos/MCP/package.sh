#!/bin/bash
# Package an existing signed Mac helper without the host app or its credentials.
set -euo pipefail
app="${1:?Expected Sunset.app}"
output="${2:?Expected output ZIP path}"
case "$output" in /*) ;; *) output="$PWD/$output";; esac
[[ "$output" == *.zip && ! -e "$output" ]] || { echo "Choose a new ZIP path" >&2; exit 2; }
here="$(cd "$(dirname "$0")" && pwd)"
bin="$app/Contents/Helpers/sunset-mcp"
resources="$app/Contents/Resources"
codesign --verify --deep --strict --all-architectures "$app"
codesign --verify --strict --all-architectures "$bin"
archs="$(xcrun lipo -archs "$bin")"
[[ "$archs" == *arm64* && "$archs" == *x86_64* ]]
version="$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")"
[[ "$version" == "$(plutil -extract version raw "$here/plugin/plugin.json")" ]]
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
mkdir "$stage/bin"
cp "$here/plugin/"{plugin,mcp}.json "$stage/"
cp "$bin" "$resources/sunset.json" "$stage/bin/"
cp "$resources/"{LICENSE,NOTICE}.txt "$stage/"
cd "$stage"
zip -q -X "$output" plugin.json mcp.json bin/sunset-mcp bin/sunset.json LICENSE.txt NOTICE.txt
unzip -tq "$output"
