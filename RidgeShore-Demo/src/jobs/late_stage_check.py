# Databricks notebook source
# MAGIC %md
# MAGIC # Late-stage check (last task of ridge_shore_foundation_refresh)
# MAGIC Reads the pricing data product after the pipeline refreshed it and reports the row count.
# MAGIC With `fail_after_pipeline` = `true` the task fails on purpose: a staged failure for demos.
# MAGIC Default runs use `false`, so the task succeeds.

# COMMAND ----------

dbutils.widgets.text("fail_after_pipeline", "false")
dbutils.widgets.text("pricing_table", "ridge_shore_demo.hospitality_core.dp_property_price_performance")

fail_after_pipeline = dbutils.widgets.get("fail_after_pipeline").strip().lower() == "true"
pricing_table = dbutils.widgets.get("pricing_table")

if fail_after_pipeline:
    raise Exception(
        "Staged failure (fail_after_pipeline=true). "
        "Repair the run with fail_after_pipeline=false."
    )

rows = spark.table(pricing_table).count()
print(f"{pricing_table}: {rows} rows after the refresh")
