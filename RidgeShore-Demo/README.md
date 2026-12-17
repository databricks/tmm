# Ridge & Shore demo: samples.wanderbricks to a working job, a live Zerobus stream and a React app

One Declarative Automation Bundle (DAB) that, from an empty Unity Catalog workspace, builds:

1. a demo catalog `ridge_shore_demo` cloned from the Databricks sample `samples.wanderbricks` (fictional company "Ridge & Shore Stays"),
2. a 7-task Lakeflow job with a Spark Declarative Pipeline (bronze, silver, quarantine, SCD2 history, gold, a pricing data product),
3. a Zerobus Ingest producer that streams simulated smart-lock and room-sensor events into a Unity Catalog table,
4. a React app (Databricks Apps, AppKit) with a live view of that stream, a button that runs the job, and a revenue page.

All data is synthetic. Tested end to end on an AWS serverless workspace (us-west-2), including a destroy and a redeploy from empty.

```
 samples.wanderbricks ──deep clone──▶ ridge_shore_demo.hospitality (16 tables)
                                              │
 job ridge_shore_foundation_refresh           │
  replay_booking_updates ─▶ landing volume ───┼─▶ pipeline ridge_shore_foundation
   (450 events/run, ~1% labelled defects)     │     bronze ▶ silver / quarantine ▶ silver_bookings_history (SCD2)
                                              │     ▶ gold_booking_kpis_daily, dp_property_price_performance
  ▶ check_quarantine ▶ condition (> 6) ▶ log_dq_incident (hospitality_meta.dq_incidents)
  ▶ check_pricing_product (SQL) ▶ late_stage_check

 job ridge_shore_zerobus_producer ──Zerobus gRPC──▶ hospitality_core.zerobus_room_sensor_events (managed Delta table)
                                                          │
 app ridge-shore-hub (service principal, read-only) ◀─────┴── SQL warehouse ── gold, pricing product, meta tables
   Real-time Events: live Zerobus panel · "Run the foundation job" · job output · DQ incidents
   Revenue Command Center: demand ridge west to east · KPIs vs previous 90 days · trend · price suggestions · price vs rating
```

## Repository layout

| Path | What it is |
|---|---|
| `databricks.yml` | Bundle `ridgeshore_demo`, target `demo`, variables |
| `resources/data.yml` | Catalog, 4 schemas, landing volume, SQL warehouse, secret scope |
| `resources/foundation.pipeline.yml` | Pipeline `ridge_shore_foundation` (serverless, triggered) |
| `resources/foundation_refresh.job.yml` | The 7-task job (schedule defined, PAUSED) |
| `resources/test_pipelines.yml` | Three demo copies of the pipeline, `ridge_shore_foundation_test1..3`, each with its own schema `hospitality_core_test1..3` |
| `resources/zerobus_producer.job.yml` | Zerobus producer (serverless environment installs the SDK) |
| `resources/setup.job.yml` | One-time setup job (see below) |
| `resources/app.yml` | App `ridge-shore-hub` with warehouse and job bindings |
| `src/setup/` | Clone, rebrand, Zerobus table, metadata tables, Zerobus identity, app grants |
| `src/pipelines/foundation/transformations/` | Pipeline SQL (bronze, silver, gold) |
| `src/replay/`, `src/jobs/` | Job notebooks and the SQL check task |
| `src/zerobus/room_sensor_producer.py` | The Zerobus producer |
| `app/` | The React/AppKit app (`client/`, `server/`, `config/queries/*.sql`) |
| `scripts/deploy.sh`, `destroy.sh`, `storage_root.sh` | Whole flow, teardown, storage lookup |

## Start from the repo

### 1. Prerequisites
- **Databricks CLI >= 1.26** (`databricks --version`). Python 3 on the PATH (used by the scripts). Node 20+ only if you change the app.
- **A workspace** with Unity Catalog, serverless compute and Databricks Apps, plus a CLI profile for it.
  - On a Databricks FE vending machine workspace use template **AWS Stable Serverless**, region **us-west-2**, then
    `databricks auth login --host https://<workspace>.cloud.databricks.com --profile <profile>`.
  - Any other region: pass `--region <region>` to the deploy script (it builds the Zerobus endpoint).
- **The right to create a catalog.** The bundle creates the catalog `ridge_shore_demo`.
  - On a vended FEVM workspace there is no metastore root storage, so the catalog needs a storage root (the script finds the
    workspace's own external location) and you need `CREATE CATALOG` on the metastore: request the FEVM metastore permission
    **External Data Source** (AWS, your region; short-lived, auto-approved).
  - **Catalog names are unique per metastore.** FEVM workspaces in one region share a metastore. If `ridge_shore_demo` is taken
    (`Catalog 'ridge_shore_demo' already exists`), deploy with another name: `export BUNDLE_VAR_catalog=<name>`.
  - On a metastore with its own root storage you can drop the storage root: delete the `storage_root:` line in `resources/data.yml`.

### 2. Run everything
```bash
scripts/deploy.sh <profile>                 # add --region <r>, --no-job, --no-producer, --rate <events/s>
```
Takes about 25 minutes, almost all of it the foundation job on a cold serverless workspace. The app URL is printed at the end.

### 3. The same steps by hand
```bash
P=<profile>
export BUNDLE_VAR_catalog_storage_root=$(scripts/storage_root.sh $P)    # s3://... of the workspace external location
# export BUNDLE_VAR_zerobus_region=<region>     # default us-west-2
# export BUNDLE_VAR_catalog=<name>              # default ridge_shore_demo

databricks bundle deploy -p $P                  # creates all resources, builds and starts the app (about 2 min)
databricks bundle run setup -p $P               # about 2 min
BUNDLE_VAR_producer_pause_status=UNPAUSED databricks bundle deploy -p $P    # starts the continuous Zerobus producer
databricks bundle run foundation_refresh -p $P  # about 17 min (replay 5, pipeline 6, quarantine check 5)
```

| Step | What happens |
|---|---|
| `bundle deploy` | Creates catalog, schemas, volume, warehouse, secret scope, 2 pipelines (`ridge_shore_foundation`, `feeds_statistics_pipeline`), 6 jobs (`ridge_shore_setup`, `ridge_shore_foundation_refresh`, `ridge_shore_zerobus_producer`, `ridgeshore_master`, `upstream_job`, `feeds_job`) and the app. The app builds on the platform (`npm install`, `npm run build`) and starts; its queries fail with permission errors until `setup` has granted access. |
| `run setup` | `clone_wanderbricks` (16 `DEEP CLONE`s) → `rebrand` (URLs) and `zerobus_table`, `upstream_table` (creates `hospitality_feeds.upstream_data`), `meta_tables` → `zerobus_identity` (creates service principal `ridge_shore_zerobus_producer`, an OAuth secret in scope `ridge_shore_zerobus`, and the table grants Zerobus needs) → `data_quality_monitor` (anomaly detection on `hospitality_core` and `hospitality_feeds`, see below) → `grant_app` (USE CATALOG, USE SCHEMA, SELECT for the app's service principal). |
| `run foundation_refresh` | Replays 450 booking change events (about 1% with a labelled defect) into the landing volume, refreshes the pipeline, counts quarantined rows, logs a data-quality incident when the count is above 6, checks the pricing data product, runs the last check. |
| deploy with `producer_pause_status=UNPAUSED` | Starts the **continuous** job `ridge_shore_zerobus_producer`: it streams 1 event/min (`producer_rate`, 0.0166667 events/s) into `hospitality_core.zerobus_room_sensor_events` until you pause it. The platform restarts it after a failure or a platform timeout. It is deployed PAUSED first because the table and the Zerobus identity only exist after `setup`. |

The app is a bundle resource: `bundle deploy` publishes your files, `databricks bundle run ridge_shore_hub -p $P` releases a new
version of the app code (rebuild and restart). After changing `app/`, run both.

### 4. Check that it works
```bash
q() { databricks experimental aitools tools query "$1" -p $P; }
q "SELECT count(*) FROM ridge_shore_demo.hospitality_core.gold_booking_kpis_daily"          # > 0 after the job
q "SELECT count(*) FROM ridge_shore_demo.hospitality_core.dp_property_price_performance"    # > 0 after the job
q "SELECT count(*) FROM ridge_shore_demo.hospitality_core.zerobus_room_sensor_events WHERE event_time > current_timestamp() - INTERVAL 2 MINUTES"  # > 0 while the producer runs
databricks jobs list-runs --job-id <id> -p $P        # result_state SUCCESS
```
Then open the app URL (`databricks apps get ridge-shore-hub -p $P`; sign in with your workspace SSO):
- **Real-time Events:** the panel shows the "Live" pill, events per minute and rows sliding in while the producer runs.
  "Run the foundation job" starts a run (about 17 minutes) and shows its state.
- **Revenue Command Center:** demand ridge, KPI tiles, trend, price recommendations and the scatter fill in once the job has run.
  The dates are historical (2022 to 2025 sample data, not re-dated); the windows are the last 90 days of the replayed data.

### 5. Tear down
```bash
scripts/destroy.sh <profile>      # asks for 'yes'; deletes the catalog and ALL its data, the app and the Zerobus service principal
```

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `catalog` | `ridge_shore_demo` | Catalog (unique per metastore) |
| `catalog_storage_root` | none, set by `scripts/storage_root.sh` | S3 URL of the catalog's managed storage |
| `zerobus_region` | `us-west-2` | Region used to build the Zerobus endpoint |
| `source_schema`, `schema`, `landing_schema`, `meta_schema`, `feeds_schema` | `hospitality`, `hospitality_core`, `hospitality_landing`, `hospitality_meta`, `hospitality_feeds` | Schemas |
| `producer_rate` | `0.0166667` | Zerobus events per second (0.0166667 = 1 event per minute) |
| `producer_pause_status` | `PAUSED` | `UNPAUSED` starts the continuous Zerobus producer (the deploy script does this after setup) |
| `replay_batch_size` | `450` | Events replayed per run |
| `defect_rate` | `0.01` | Share of events with a labelled synthetic defect |
| `quarantine_threshold` | `6` | Quarantined rows per batch above which an incident is logged |

Set any of them with `export BUNDLE_VAR_<name>=<value>` before `bundle deploy`.
The job parameter `fail_after_pipeline=true` makes the last task fail on purpose (a staged failure for demos).

## Upstream feed job
`upstream_job` (`resources/upstream.job.yml`) runs every 30 minutes (cron `0 0/30 * * * ?`, UTC) and writes `measurement_1` .. `measurement_10`
with the current timestamp and a random value to `hospitality_feeds.upstream_data` (columns `ts`, `measurement`, `value`).
The table is created by the setup job (task `upstream_table`, `src/setup/03c_upstream_table.sql`), so on a new workspace run `bundle deploy`
and `bundle run setup` before the first run. The table has its own schema because anomaly detection is enabled per schema:
`hospitality_feeds` is monitored by the setup task `data_quality_monitor`, which learns the commit pattern (freshness). There is no data
profiling monitor on the table. Anomaly detection also evaluates completeness (row count) for every table in the schema and cannot be switched off separately.

`feeds_statistics_pipeline` (`resources/feeds_statistics.pipeline.yml`, sources in `src/pipelines/feeds_statistics/`) reads `upstream_data`
into the streaming table `upstream_data_stream` and aggregates it into the materialized view `upstream_data_stats` (`value_count`, `min_value`,
`max_value` per measurement), all in `hospitality_feeds`. `feeds_job` (`resources/feeds.job.yml`) refreshes it every 10 minutes (cron `0 0/10 * * * ?`, UTC).
Like `upstream_job`, it needs the table from `bundle run setup` first.

## More pipelines for demos
`resources/test_pipelines.yml` deploys `ridge_shore_foundation_test1`, `_test2` and `_test3`: the same source code and inputs as the
foundation pipeline, each writing to its own schema (`hospitality_core_test1..3`), because a table can belong to only one pipeline.
They are not part of the foundation job and are not run by `deploy.sh`. Run each once to fill its schema (about 2 minutes each, in parallel):
```bash
for n in 1 2 3; do databricks bundle run foundation_test$n -p $P & done; wait
```
To stop and restart the continuous producer around a demo step: deploy with `BUNDLE_VAR_producer_pause_status=PAUSED`, then cancel the
active run (`databricks jobs cancel-run <run_id>`, because pausing a continuous job only prevents new runs), and later deploy with `UNPAUSED`.

## Data quality monitoring
The setup job enables **anomaly detection** (Data Quality Monitoring) on the schema `hospitality_core` (task `data_quality_monitor`,
`src/setup/06_data_quality_monitor.py`). Per table it learns from the commit history **when the next commit is expected** (freshness)
and **how many rows to expect per 24 hours** (completeness). The continuous producer gives the Zerobus table a steady commit pattern to
learn. Tables show **Training** until the baseline is built, then a health status. Results: the **Quality** tab of the table in Catalog
Explorer and `system.data_quality_monitoring.table_results` (default access: account admins).
Keep the producer running: a stopped producer is a freshness anomaly, and gaps teach the model a worse pattern.
To pause it: `BUNDLE_VAR_producer_pause_status=PAUSED databricks bundle deploy -p $P`.

## Design notes
- **Why the grants run in the setup job, not in the bundle:** the app's service principal exists only after the app does, and the
  app depends on the job, which depends on the pipeline, which depends on the schemas. Grants in the bundle would be a cycle.
- **Why the app build does not touch the warehouse:** `npm run build` only syncs plugins. Query types are generated by
  `npm run typegen` (needs `DATABRICKS_CONFIG_PROFILE` and `DATABRICKS_WAREHOUSE_ID`) and committed in
  `app/shared/appkit-types/analytics.d.ts`. After you edit a query in `app/config/queries/`, run typegen and commit the file.
- **Continuous job:** `resources/zerobus_producer.job.yml` uses `continuous` with one run at a time, so there is no overlap and a gap only
  on a restart. At 1 event/min the table grows by about 1,440 rows a day.
- **Zerobus on serverless works.** The SDK installs from the job environment in `resources/zerobus_producer.job.yml`. The producer must
  not call `sys.exit(0)` (serverless counts it as a failure); the script only exits on error.
- **Zerobus table:** `zerobus_room_sensor_events` is a managed Delta table in Unity Catalog, written by the Zerobus service (the
  table history shows `WRITE` commits without a user). The producer's service principal needs explicit table-level `SELECT, MODIFY`.
- **Metadata tables** (`replay_cursor`, `dq_incidents`) are created in setup so the app can read them before the first incident.
- The pipeline reads `silver_booking_updates` from `booking_updates_checked`. An earlier copy of this source had a typo
  (`booking_updates_checkedxx`) that made the pipeline fail; it is fixed here.

## Design decisions (2026-12-15)
What was decided while extending the bundle, and why. The workspace is `fevm-ridgeshore-demo-dp`; every change below is a bundle resource,
so a new workspace gets it from `bundle deploy` and `bundle run setup`.

| Decision | Why |
|---|---|
| **The bundle defaults match the live producer: `producer_rate` = `0.0166667` (1 event per minute).** Changed in `databricks.yml`, `scripts/deploy.sh` and this README. | The workspace job had been changed to 1/min while the bundle still said 1/s. A plain deploy would have raised the rate 60-fold and overwritten the workspace description. |
| **Deploy with `BUNDLE_VAR_producer_pause_status=UNPAUSED`** on an existing workspace. The default stays `PAUSED`. | `PAUSED` is right for a first deploy (the table and identity do not exist yet), but a plain deploy later would pause the running producer. |
| **Duplicate producer rows are known and not fixed.** About 25 per hour since the rate dropped; none before. | At 1 event/min the Zerobus stream sits idle, the SDK logs `Server ack timeout: no response for 60000ms`, recovers the stream and re-sends the unacknowledged record, which had already been committed. Duplicates share `event_time` and `device_id`. Options: deduplicate downstream, keep the stream busy, or raise the rate. |
| **Anomaly detection is per schema, and both checks always run.** There is no setting to switch off freshness or completeness; only tables can be excluded. | At 1 commit per second the Quality tab said "Too frequently updating" and freshness was not evaluated. Completeness was fine (about 85,700 rows a day against a predicted 85,900). At 1/min the row count is far below that baseline and may be flagged. |
| **`upstream_data` lives in its own schema, `hospitality_feeds`** (variable `feeds_schema`), and the setup task `data_quality_monitor` enables anomaly detection on both schemas. No data profiling monitor on the table. | Because monitoring is per schema, a separate schema gives the feed its own freshness check. The author asked for freshness only and no profiling. |
| **The monitor is created in the setup job, not as a bundle resource** (`data_quality_monitors` exists). | It needs the schema's or table's UUID. The table only exists after `setup`, which runs after `bundle deploy`, so a bundle resource would fail on a fresh workspace. |
| **The table DDL is a setup task (`upstream_table`).** `upstream_job` and `feeds_job` therefore need `bundle run setup` once on a new workspace. | Matches how `zerobus_table` and `meta_tables` are created, and keeps `upstream_job` a pure insert. |
| **Task parameter names must not equal job parameter names.** The SQL parameter is `feeds_schema`, not `schema`. | Databricks pushes job-level parameters down to tasks with the same name. The setup job's `schema` (`hospitality_core`) overrode the task value, and the first run created `upstream_data` in the wrong schema. |
| **`ridgeshore_master` runs `ridge_shore_foundation_refresh` as a child job every 30 minutes; the refresh has no schedule of its own.** `max_concurrent_runs` is 1 on both. | One master run shows the whole flow. If the pipeline fails, the pipeline task and the child run fail, and so does the master (the root cause is visible in the child run). The refresh took about 17 minutes on a cold start, so a trigger that lands during a run is skipped. |
| **`upstream_job` every 30 minutes, `feeds_job` every 10 minutes** (`feeds_statistics_pipeline`: streaming table `upstream_data_stream`, materialized view `upstream_data_stats` with count, min and max per measurement, in `hospitality_feeds`). | The pipeline only has new data every third run; the extra refreshes are cheap and show a steady pipeline for monitoring. |
| **`ridge_shore_test1..3` do nothing, on purpose.** `test1` runs once a week (Mondays 09:00 UTC) and then runs `test2`, which then runs `test3` (run-job tasks). The tasks are serverless Python no-ops (`src/jobs/noop.py`). | Material for monitoring examples: runs, durations and a failure that propagates up a chain. Pause by setting `pause_status: PAUSED` in `resources/test_jobs.yml`. |
| **The `ridge_shore_foundation_test1..3` pipelines are leftovers, kept.** Not referenced by any job. | They are demo copies of the foundation pipeline (`resources/test_pipelines.yml`), each writing to its own schema. |

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `Metastore storage root URL does not exist` on deploy | No storage root: export `BUNDLE_VAR_catalog_storage_root=$(scripts/storage_root.sh <profile>)` |
| `PERMISSION_DENIED ... does not have CREATE CATALOG on Metastore` | Request the FEVM metastore permission External Data Source, or ask a metastore admin |
| `Catalog 'ridge_shore_demo' already exists` | The name is taken in the shared metastore (another workspace). Use another `BUNDLE_VAR_catalog` |
| App shows "Could not load" or permission errors | `bundle run setup` has not run yet (or `grant_app` failed). Re-run it |
| Live panel: "No events in the last 15 minutes" | The continuous producer is paused or restarting: check the job `ridge_shore_zerobus_producer` or deploy with `BUNDLE_VAR_producer_pause_status=UNPAUSED` |
| Producer fails with a Zerobus auth error | The setup task `zerobus_identity` did not run or the secret scope was recreated: `bundle run setup --only zerobus_identity` |
| Zerobus endpoint not reachable | `zerobus_region` does not match the workspace region |
| Revenue page empty | The foundation job has not run yet |
| Opening the app shows the Okta login | Normal: the app uses workspace SSO. A scripted browser has no session; sign in once |
| `bundle destroy` leaves the service principal | By design: the setup job creates it. `scripts/destroy.sh` deletes it |

## Not included
Genie chat and spaces, embedded AI/BI dashboards, the Lakebase decision log, an LLM price suggestion and the host portal of the original
Gartner demo app. Nothing here depends on other catalogs or on the original workspace.
