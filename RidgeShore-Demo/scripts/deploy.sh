#!/usr/bin/env bash
# One command for the whole flow after the prerequisites are met (see README, "Start from the repo").
# Usage: scripts/deploy.sh <databricks-profile> [--region us-west-2] [--no-job] [--no-producer] [--rate 0.0166667]
#   1. bundle deploy        catalog, schemas, volume, warehouse, pipeline, jobs, secret scope, app
#   2. run setup            clone samples.wanderbricks, Zerobus table + identity, metadata tables, app grants
#   3. deploy again with the producer UNPAUSED: the continuous Zerobus job feeds the live panel and
#      data quality monitoring (1 event/min by default, runs until you pause or destroy it)
#   4. run foundation_refresh   the 7-task job (about 17 minutes on a cold serverless workspace)
# Each step stops the script on failure. Re-running is safe (everything is idempotent).
set -euo pipefail
cd "$(dirname "$0")/.."

PROFILE="${1:?usage: scripts/deploy.sh <databricks-profile> [--region R] [--no-job] [--no-producer] [--rate N]}"
shift || true
REGION="us-west-2"; RUN_JOB=1; RUN_PRODUCER=1; RATE=0.0166667
while [ $# -gt 0 ]; do
  case "$1" in
    --region) REGION="$2"; shift 2;;
    --no-job) RUN_JOB=0; shift;;
    --no-producer) RUN_PRODUCER=0; shift;;
    --rate) RATE="$2"; shift 2;;
    *) echo "unknown option: $1" >&2; exit 2;;
  esac
done

echo "== Checking the profile"
databricks current-user me -p "$PROFILE" >/dev/null || { echo "Profile '$PROFILE' is not logged in: databricks auth login --host <url> --profile $PROFILE" >&2; exit 1; }
databricks auth describe -p "$PROFILE" 2>&1 | grep -E "^Host" || true

echo "== Looking up the workspace's external location (managed storage for the new catalog)"
export BUNDLE_VAR_catalog_storage_root="$(scripts/storage_root.sh "$PROFILE")"
export BUNDLE_VAR_zerobus_region="$REGION"
export BUNDLE_VAR_producer_rate="$RATE"
echo "storage root: $BUNDLE_VAR_catalog_storage_root | zerobus region: $REGION"

echo "== 1/4 bundle deploy"
databricks bundle deploy -p "$PROFILE"

echo "== 2/4 setup job (clone, Zerobus table and identity, metadata tables, app grants)"
databricks bundle run setup -p "$PROFILE"

if [ "$RUN_PRODUCER" = 1 ]; then
  echo "== 3/4 start the continuous Zerobus producer ($RATE events/s)"
  BUNDLE_VAR_producer_pause_status=UNPAUSED databricks bundle deploy -p "$PROFILE"
else
  echo "== 3/4 producer left PAUSED (--no-producer). Start it later: BUNDLE_VAR_producer_pause_status=UNPAUSED databricks bundle deploy"
fi

if [ "$RUN_JOB" = 1 ]; then
  echo "== 4/4 foundation job (7 tasks)"
  databricks bundle run foundation_refresh -p "$PROFILE"
else
  echo "== 4/4 foundation job skipped (--no-job): the app's revenue page stays empty until you run it"
fi

echo "== Done. App:"
databricks apps get ridge-shore-hub -p "$PROFILE" -o json | python3 -c "import sys,json;d=json.load(sys.stdin);print(d['url'], '|', d['app_status']['state'])"
