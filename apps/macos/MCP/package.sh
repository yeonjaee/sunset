#!/bin/bash
# Build private candidates only. Never read signing keys or upload artifacts.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
version="$(plutil -extract version raw "$here/plugin/plugin.json")"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
[[ "$version" == "$(plutil -extract version raw "$here/claude/plugin.json")" ]]
if [[ "${1:-}" == --standalone ]]; then
  out="$(cd "${2:?Expected build folder}" && pwd)"
  bin="$out/sunset-mcp"
  schedule="$root/data/sunset.json"
  openai="$out/Sunset-OpenAI-$version.zip"
else
  # Also support the original signed .app to OpenAI ZIP workflow.
  app="${1:?Expected Sunset.app}"
  openai="${2:?Expected output ZIP path}"
  case "$openai" in /*) ;; *) openai="$PWD/$openai";; esac
  codesign --verify --deep --strict --all-architectures "$app"
  [[ "$version" == "$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")" ]]
  bin="$app/Contents/Helpers/sunset-mcp"
  schedule="$app/Contents/Resources/sunset.json"
fi
codesign --verify --strict --all-architectures "$bin"
archs="$(xcrun lipo -archs "$bin")"
[[ "$archs" == *arm64* && "$archs" == *x86_64* ]]
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
archive() {
  local output="$1"
  shift
  [[ "$output" == *.zip && ! -e "$output" ]] || { echo "Choose a new ZIP path" >&2; exit 2; }
  (cd "$stage" && zip -q -X "$output" "$@")
  unzip -tq "$output"
}
mkdir "$stage/bin"
cp "$bin" "$stage/bin/sunset-mcp"
cp "$schedule" "$stage/bin/sunset.json"
# Plugins already namespace commands. Personal installs need the sunset- prefix.
skills=()
for action in check migrate; do
  mkdir -p "$stage/skills/$action"
  file="skills/$action/SKILL.md"
  sed "s/^name: sunset-$action$/name: $action/" "$here/skills/sunset-$action/SKILL.md" > "$stage/$file"
  skills+=("$file")
done
cp "$root/LICENSE" "$stage/LICENSE.txt"
cp "$root/NOTICE" "$stage/NOTICE.txt"
cp "$here/plugin/"{plugin,mcp}.json "$stage/"
mkdir "$stage/assets"
cp "$here/plugin/icon.png" "$stage/assets/"
archive "$openai" plugin.json mcp.json assets/icon.png bin/{sunset-mcp,sunset.json} "${skills[@]}" LICENSE.txt NOTICE.txt
[[ "$1" == --standalone ]] || exit 0

mkdir "$stage/.claude-plugin"
mv "$stage/bin" "$stage/server"
cp "$stage/assets/icon.png" "$stage/.claude-plugin/"
cp "$here/claude/plugin.json" "$stage/.claude-plugin/"
cp "$here/claude/mcp.json" "$stage/.mcp.json"
cp "$here/claude/README.md" "$stage/"
cp "$stage/LICENSE.txt" "$stage/LICENSE"
archive "$out/Sunset-Claude-$version.zip" .claude-plugin/{plugin.json,icon.png} .mcp.json README.md LICENSE NOTICE.txt \
  server/{sunset-mcp,sunset.json} "${skills[@]}"
for skill in sunset-check sunset-migrate; do
  mkdir "$stage/$skill"
  cp "$here/skills/$skill/SKILL.md" "$stage/$skill/"
done
archive "$out/Sunset-Skill-$version.zip" sunset-{check,migrate}/SKILL.md LICENSE NOTICE.txt

mv "$stage/server" "$stage/Sunset-MCP"
cp "$stage/"{LICENSE.txt,NOTICE.txt} "$stage/Sunset-MCP/"
cp "$here/README.md" "$stage/Sunset-MCP/"
archive "$out/Sunset-MCP-$version-macOS.zip" Sunset-MCP/{sunset-mcp,sunset.json,README.md,LICENSE.txt,NOTICE.txt}
(cd "$out" && shasum -a 256 Sunset-*.zip > SHA256SUMS.txt)
