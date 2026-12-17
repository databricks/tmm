"""Simulated smart-lock and room-presence sensors streaming into a Delta table through Zerobus Ingest.

Feeds the live "Room sensors" panel in the app. Each simulated room walks a realistic cycle:
  guest inside, locked -> guest leaves (unlock) -> sensor: no guest -> door locks (ready for service)
  -> someone enters (unlock) -> sensor: guest present -> locked from inside
About 40% of events are heartbeats. Property ids come from the cloned properties table (3 per destination).
Room numbers and device ids are simulated. Every row carries is_synthetic = TRUE, ingested_via = 'zerobus'.

Runs as a Lakeflow job task (continuous job: it runs until stopped, and the platform restarts it after a failure). Credentials of the Zerobus service principal come from a secret scope.
"""

import argparse
import json
import random
import sys
import time
from datetime import datetime, timezone

ROOMS_PER_PROPERTY = 8
LAYOUT_SEED = 20261104
HEARTBEAT_SHARE = 0.4
# (presence, lock_state, what changed to get here)
CYCLE = [
    ("guest", "locked", None),
    ("guest", "unlocked", "lock"),
    ("no_guest", "unlocked", "sensor"),
    ("no_guest", "locked", "lock"),
    ("no_guest", "unlocked", "lock"),
    ("guest", "unlocked", "sensor"),
    ("guest", "locked", "lock"),
]


class Rooms:
    def __init__(self, property_ids, rng):
        self.rng = rng
        self.rooms = []
        layout = random.Random(LAYOUT_SEED)
        for pid in property_ids:
            used = set()
            while len(used) < ROOMS_PER_PROPERTY:
                used.add(f"{layout.randint(1, 6)}{layout.randint(1, 18):02d}")
            for room in sorted(used):
                self.rooms.append({"property_id": pid, "room": room, "step": rng.randrange(len(CYCLE) - 1)})

    def next_event(self):
        r = self.rng.choice(self.rooms)
        changed = "heartbeat"
        if self.rng.random() >= HEARTBEAT_SHARE:
            r["step"] = 1 if r["step"] + 1 >= len(CYCLE) else r["step"] + 1
            changed = CYCLE[r["step"]][2]
        presence, lock_state, _ = CYCLE[r["step"]]
        return {
            # Zerobus JSON records take TIMESTAMP columns as integer epoch microseconds.
            "event_time": int(datetime.now(timezone.utc).timestamp() * 1_000_000),
            "property_id": r["property_id"],
            "room_number": r["room"],
            "device_id": f"rs-{r['property_id']}-{r['room']}",
            "lock_state": lock_state,
            "presence": presence,
            "changed": changed,
            "is_synthetic": True,
            "ingested_via": "zerobus",
        }


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--catalog", default="ridge_shore_demo")
    p.add_argument("--schema", default="hospitality_core")
    p.add_argument("--source-schema", default="hospitality")
    p.add_argument("--secret-scope", default="ridge_shore_zerobus")
    p.add_argument("--region", default="us-west-2")
    p.add_argument("--rate", type=float, default=1.0, help="events per second")
    p.add_argument("--minutes", type=float, default=0.0, help="stop after this many minutes; 0 = run until stopped")
    p.add_argument("--dry-run", action="store_true")
    a = p.parse_args()

    from databricks.sdk import WorkspaceClient
    from pyspark.sql import SparkSession

    spark = SparkSession.builder.getOrCreate()
    ids = [r[0] for r in spark.sql(f"""
        SELECT property_id FROM (
          SELECT property_id, row_number() OVER (PARTITION BY destination_id ORDER BY property_id) AS rn
          FROM {a.catalog}.{a.source_schema}.properties) WHERE rn <= 3 ORDER BY property_id""").collect()]
    rooms = Rooms(ids, random.Random())
    print(f"{len(rooms.rooms)} simulated rooms in {len(ids)} properties", flush=True)
    if a.dry_run:
        for _ in range(5):
            print(json.dumps(rooms.next_event()))
        return 0

    w = WorkspaceClient()
    client_id = w.dbutils.secrets.get(a.secret_scope, "client_id")
    client_secret = w.dbutils.secrets.get(a.secret_scope, "client_secret")
    workspace_url = w.config.host.rstrip("/")
    endpoint = f"https://{w.get_workspace_id()}.zerobus.{a.region}.cloud.databricks.com"
    table = f"{a.catalog}.{a.schema}.zerobus_room_sensor_events"

    from zerobus.sdk.sync import ZerobusSdk
    from zerobus.sdk.shared import RecordType, StreamConfigurationOptions, TableProperties

    sdk = ZerobusSdk(endpoint, workspace_url)

    def open_stream():
        return sdk.create_stream(client_id, client_secret, TableProperties(table),
                                 StreamConfigurationOptions(record_type=RecordType.JSON))

    stream = open_stream()
    print(f"table={table} endpoint={endpoint} rate={a.rate}/s minutes={a.minutes}", flush=True)
    interval = 1.0 / a.rate
    deadline = time.monotonic() + a.minutes * 60 if a.minutes > 0 else float("inf")
    sent, last_offset, start, pending = 0, None, time.monotonic(), None
    while time.monotonic() < deadline:
        event = pending or rooms.next_event()
        try:
            last_offset = stream.ingest_record_offset(event)
            pending = None
            sent += 1
            if sent % 500 == 0:
                stream.wait_for_offset(last_offset)
                print(f"sent {sent} (acknowledged up to offset {last_offset})", flush=True)
        except Exception as exc:  # Zerobus closes streams now and then: reopen with capped backoff
            pending = event
            print(f"stream closed after {sent} events ({exc}); reconnecting", flush=True)
            try:
                stream.close()
            except Exception:
                pass
            for attempt in range(8):
                time.sleep(min(30, 2 ** attempt))
                try:
                    stream = open_stream()
                    break
                except Exception as exc2:
                    print(f"reconnect attempt {attempt + 1} failed: {exc2}", file=sys.stderr, flush=True)
            else:
                print("could not reconnect", file=sys.stderr)
                return 1
            start = time.monotonic() - sent * interval
            continue
        time.sleep(max(0.0, start + sent * interval - time.monotonic()))
    if last_offset is not None:
        stream.flush()
        stream.wait_for_offset(last_offset)
    stream.close()
    print(f"done: {sent} events sent and acknowledged", flush=True)
    return 0


if __name__ == "__main__":
    rc = main()
    if rc:  # serverless treats sys.exit(0) as a failure, so only exit on error
        sys.exit(rc)
