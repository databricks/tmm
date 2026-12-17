#!/usr/bin/env bash
# Remove everything this project created in the workspace. DESTRUCTIVE: deletes the catalog with all its data.
# Usage: scripts/destroy.sh <databricks-profile>
set -euo pipefail
cd "$(dirname "$0")/.."
PROFILE="${1:?usage: scripts/destroy.sh <databricks-profile>}"
databricks auth describe -p "$PROFILE" 2>&1 | grep -E "^Host"
read -r -p "Delete the bundle ridgeshore_demo and the catalog ridge_shore_demo in THIS workspace? Type 'yes': " ok
[ "$ok" = "yes" ] || { echo "aborted"; exit 1; }
export BUNDLE_VAR_catalog_storage_root="$(scripts/storage_root.sh "$PROFILE")"
databricks bundle destroy -p "$PROFILE" --auto-approve
# The Zerobus service principal is created by the setup job, outside the bundle.
SP="$(databricks service-principals list -p "$PROFILE" --filter 'displayName eq "ridge_shore_zerobus_producer"' -o json | python3 -c "import sys,json;d=json.load(sys.stdin);print(d[0]['id'] if d else '')")"
[ -n "$SP" ] && databricks service-principals delete "$SP" -p "$PROFILE" && echo "deleted service principal $SP"
echo "done"
