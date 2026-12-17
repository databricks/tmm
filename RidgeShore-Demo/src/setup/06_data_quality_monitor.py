# Databricks notebook source
# MAGIC %md
# MAGIC # Data quality monitoring (anomaly detection) on the schemas
# MAGIC Enables anomaly detection on the schemas listed in the widget `schemas` (comma separated): the schema that holds the pipeline
# MAGIC outputs and the Zerobus table, and the schema of the synthetic upstream feed table.
# MAGIC For every table it learns, from the commit history, when the next commit is expected (**freshness**) and how many rows
# MAGIC to expect per 24 hours (**completeness**). Anomaly detection is a schema-level setting: both checks run for every table
# MAGIC in a monitored schema and cannot be switched off separately, only tables can be excluded.
# MAGIC Results: `system.data_quality_monitoring.table_results` and the **Quality** tab of each table in Catalog Explorer.
# MAGIC It is created here and not as a bundle resource, because the monitor needs the schema's UUID, which is only known after the schema exists.
# MAGIC Idempotent.

# COMMAND ----------

dbutils.widgets.text("catalog", "ridge_shore_demo")
dbutils.widgets.text("schemas", "hospitality_core,hospitality_feeds")
catalog = dbutils.widgets.get("catalog")
schemas = [s.strip() for s in dbutils.widgets.get("schemas").split(",") if s.strip()]

# COMMAND ----------

from databricks.sdk import WorkspaceClient
from databricks.sdk.service.dataquality import AnomalyDetectionConfig, Monitor

w = WorkspaceClient()
for schema in schemas:
    schema_id = w.schemas.get(f"{catalog}.{schema}").schema_id
    try:
        existing = w.data_quality.get_monitor("schema", schema_id)
        print("monitor already exists for", f"{catalog}.{schema}", existing.anomaly_detection_config is not None)
    except Exception as exc:  # no monitor yet
        print("no monitor yet for", f"{catalog}.{schema}:", type(exc).__name__)
        created = w.data_quality.create_monitor(Monitor(object_type="schema", object_id=schema_id, anomaly_detection_config=AnomalyDetectionConfig()))
        print("created anomaly detection monitor for", f"{catalog}.{schema}", "id", created.object_id)
