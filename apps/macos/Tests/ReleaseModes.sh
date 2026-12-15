#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Invalid channel combinations must fail before invoking the compiler or a signer.
reject() {
  local mode="$1" reason="$2" output
  shift 2
  if output=$(env -i PATH=/usr/bin:/bin "$@" bash build.sh "$mode" 2>&1); then
    echo "Unexpected success for $mode" >&2
    exit 1
  else
    [[ $? == 2 && "$output" == *"$reason"* ]] || { echo "$output" >&2; exit 1; }
  fi
}

reject release 'Developer ID Application' SUNSET_PUBLIC=1
reject release-adhoc 'SUNSET_PUBLIC=1'
reject release-adhoc 'public schedule' SUNSET_PUBLIC=1 SUNSET_PRIVATE_SYNC=1
reject release-adhoc 'public schedule' SUNSET_PUBLIC=1 SUNSET_DATA_URL=https://example.org
reject release-adhoc 'signing identity' SUNSET_PUBLIC=1 SIGN_IDENTITY=test
reject release-adhoc 'notary profile' SUNSET_PUBLIC=1 NOTARY_PROFILE=test
echo 'PASS · explicit ad-hoc opt-in, public channel isolation and notarized release requirements'
