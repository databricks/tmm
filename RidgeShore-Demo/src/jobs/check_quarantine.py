# Databricks notebook source
# MAGIC %md
# MAGIC # Count quarantined rows for this replay batch
# MAGIC Sets the task value `quarantine_count`. The job's If/else condition compares it with the threshold.

# COMMAND ----------

dbutils.widgets.text("quarantine_table", "ridge_shore_demo.hospitality_core.quarantine_booking_updates")
dbutils.widgets.text("batch_id", "")

quarantine_table = dbutils.widgets.get("quarantine_table")
batch_id = dbutils.widgets.get("batch_id")

count = 0
if batch_id:
    count = spark.sql(
        f"SELECT count(*) AS c FROM {quarantine_table} WHERE replay_batch_id = :batch_id", args={"batch_id": batch_id}
    ).first()["c"]
dbutils.jobs.taskValues.set(key="quarantine_count", value=int(count))
print(f"batch {batch_id or '(none)'}: {count} quarantined rows")
