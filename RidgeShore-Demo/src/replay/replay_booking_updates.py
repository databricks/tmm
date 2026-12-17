# Databricks notebook source
# MAGIC %md
# MAGIC # Replay booking change events (Ridge & Shore Stays, fictional)
# MAGIC Writes the next slice of the simulated change feed `booking_updates` as one JSON-lines file into the landing volume.
# MAGIC The foundation pipeline picks the file up with Auto Loader.
# MAGIC
# MAGIC * **Replayed, not live:** business dates (`created_at`, `updated_at`, stay dates) stay historical. `replayed_at` is the real time of the replay.
# MAGIC * **Order:** events are replayed in `updated_at` order. `replay_seq` is a unique sequence number, because 486 (booking, `updated_at`) pairs repeat in the sample.
# MAGIC * **Labelled synthetic defects:** about `defect_rate` of the events get one defect (`replay_defect` says which), so the quarantine has work to do. The sample also has 18 native events with a non-positive amount.
# MAGIC * **Idempotent cursor:** `cursor_table` stores the last replayed `replay_seq`. When the feed is exhausted, the notebook writes nothing.

# COMMAND ----------

dbutils.widgets.text("source_table", "ridge_shore_demo.hospitality.booking_updates")
dbutils.widgets.text("landing_path", "/Volumes/ridge_shore_demo/hospitality_landing/booking_events/booking_updates")
dbutils.widgets.text("cursor_table", "ridge_shore_demo.hospitality_meta.replay_cursor")
dbutils.widgets.text("batch_size", "800")
dbutils.widgets.text("defect_rate", "0.01")

source_table = dbutils.widgets.get("source_table")
landing_path = dbutils.widgets.get("landing_path")
cursor_table = dbutils.widgets.get("cursor_table")
batch_size = int(dbutils.widgets.get("batch_size"))
defect_rate = float(dbutils.widgets.get("defect_rate"))

# COMMAND ----------

import os
from datetime import datetime, timezone

from pyspark.sql import Window
from pyspark.sql import functions as F

spark.sql(f"""
  CREATE TABLE IF NOT EXISTS {cursor_table} (
    stream STRING, last_seq BIGINT, batch_id STRING, events BIGINT, defects BIGINT, file_path STRING, replayed_at TIMESTAMP)
  COMMENT 'Ridge & Shore Stays (fictional) - replay cursor: one row per replayed batch of the booking change feed.'
""")
last_seq = spark.sql(
    f"SELECT coalesce(max(last_seq), 0) AS s FROM {cursor_table} WHERE stream = 'booking_updates'"
).first()["s"]

ordered = spark.table(source_table).withColumn(
    "replay_seq", F.row_number().over(Window.orderBy("updated_at", "booking_update_id", "booking_id"))
)
batch = ordered.where((F.col("replay_seq") > last_seq) & (F.col("replay_seq") <= last_seq + batch_size))

# COMMAND ----------

# Deterministic defects: the same replay_seq always gets the same defect.
is_defect = (F.abs(F.xxhash64("replay_seq")) % 10000) < int(defect_rate * 10000)
kind = F.col("replay_seq") % 3
defect = F.when(is_defect & (kind == 0), "checkout_before_checkin") \
          .when(is_defect & (kind == 1), "negative_amount") \
          .when(is_defect & (kind == 2), "unknown_property")

now = datetime.now(timezone.utc)
batch_id = now.strftime("%Y%m%dT%H%M%SZ")

events = (
    batch.withColumn("replay_defect", defect)
    .withColumn("check_in_orig", F.col("check_in"))
    .withColumn("check_in", F.when(F.col("replay_defect") == "checkout_before_checkin", F.col("check_out")).otherwise(F.col("check_in")))
    .withColumn("check_out", F.when(F.col("replay_defect") == "checkout_before_checkin", F.col("check_in_orig")).otherwise(F.col("check_out")))
    .withColumn("total_amount", F.when(F.col("replay_defect") == "negative_amount", -F.abs(F.col("total_amount"))).otherwise(F.col("total_amount")))
    .withColumn("property_id", F.when(F.col("replay_defect") == "unknown_property", F.col("property_id") + 9000000).otherwise(F.col("property_id")))
    .drop("check_in_orig")
    .withColumn("replay_batch_id", F.lit(batch_id))
    .withColumn("replayed_at", F.lit(now).cast("timestamp"))
    .orderBy("replay_seq")
)

rows = [r[0] for r in events.select(F.to_json(F.struct(*events.columns))).collect()]
if not rows:
    print(f"Feed exhausted at replay_seq {last_seq}. Nothing written.")
    dbutils.jobs.taskValues.set(key="batch_id", value="")
    dbutils.notebook.exit("exhausted")

# COMMAND ----------

os.makedirs(landing_path, exist_ok=True)
file_path = f"{landing_path}/booking_updates_{batch_id}.json"
with open(file_path, "w") as f:
    f.write("\n".join(rows) + "\n")

new_last = last_seq + len(rows)
n_defects = events.where(F.col("replay_defect").isNotNull()).count()
spark.sql(
    f"INSERT INTO {cursor_table} VALUES ('booking_updates', :last_seq, :batch_id, :events, :defects, :file_path, :replayed_at)",
    args={"last_seq": new_last, "batch_id": batch_id, "events": len(rows), "defects": n_defects,
          "file_path": file_path, "replayed_at": now},
)
dbutils.jobs.taskValues.set(key="batch_id", value=batch_id)
print(f"Replayed {len(rows)} events (seq {last_seq + 1}..{new_last}, {n_defects} labelled defects) to {file_path}")
