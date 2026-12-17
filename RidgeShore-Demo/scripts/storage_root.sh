#!/usr/bin/env bash
# Print the workspace's own external location URL (FEVM creates one per workspace, named *-el-*).
# Usage: export BUNDLE_VAR_catalog_storage_root=$(scripts/storage_root.sh <profile>)
set -euo pipefail
PROFILE="${1:?usage: storage_root.sh <databricks-profile>}"
databricks external-locations list -p "$PROFILE" -o json | python3 -c "
import sys, json
locs = [l for l in json.load(sys.stdin) if '-el-' in l['name'] and not l['name'].startswith('__')]
if len(locs) != 1:
    sys.exit('expected exactly one workspace external location (*-el-*), found: ' + str([l['name'] for l in locs]))
print(locs[0]['url'].rstrip('/'))"
