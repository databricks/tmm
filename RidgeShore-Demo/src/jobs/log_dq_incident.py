# Databricks notebook source
# MAGIC %md
# MAGIC # Log a data-quality incident
# MAGIC Runs only on the job's "true" branch: the batch quarantined more rows than the threshold.
# MAGIC Writes one row per incident, with the failed rules, for the platform team and the consuming domains.

# COMMAND ----------

dbutils.widgets.text("incident_table", "ridge_shore_demo.hospitality_meta.dq_incidents")
dbutils.widgets.text("quarantine_table", "ridge_shore_demo.hospitality_core.quarantine_booking_updates")
dbutils.widgets.text("batch_id", "")
dbutils.widgets.text("quarantine_count", "0")
dbutils.widgets.text("threshold", "10")

incident_table = dbutils.widgets.get("incident_table")
quarantine_table = dbutils.widgets.get("quarantine_table")
batch_id = dbutils.widgets.get("batch_id")

spark.sql(f"""
  CREATE TABLE IF NOT EXISTS {incident_table} (
    detected_at TIMESTAMP, source_table STRING, batch_id STRING, quarantined_rows BIGINT, threshold BIGINT,
    failed_rules MAP<STRING, BIGINT>)
  COMMENT 'Ridge & Shore Stays (fictional) - data-quality incidents raised by the foundation refresh job.'
""")
spark.sql(
    f"""
    INSERT INTO {incident_table}
    SELECT current_timestamp(), :source_table, :batch_id, :quarantined_rows, :threshold,
           map_from_entries(collect_list(struct(rule, n)))
    FROM (SELECT rule, count(*) AS n FROM {quarantine_table} LATERAL VIEW explode(failed_rules) AS rule
          WHERE replay_batch_id = :batch_id GROUP BY rule)
    """,
    args={"source_table": quarantine_table, "batch_id": batch_id,
          "quarantined_rows": int(dbutils.widgets.get("quarantine_count")),
          "threshold": int(dbutils.widgets.get("threshold"))},
)
print(f"incident logged for batch {batch_id}")
