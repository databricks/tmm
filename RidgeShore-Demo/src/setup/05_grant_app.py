# Databricks notebook source
# MAGIC %md
# MAGIC # Grant the app read access
# MAGIC The app runs as its own service principal. It needs USE CATALOG, USE SCHEMA and SELECT on the schemas it reads.
# MAGIC The grants cannot live in the bundle: they would depend on the app, and the app depends on the job, which depends on the schemas.
# MAGIC Run this after `bundle deploy` (the deploy creates the app). Idempotent.

# COMMAND ----------

dbutils.widgets.text("catalog", "ridge_shore_demo")
dbutils.widgets.text("schemas", "hospitality,hospitality_core,hospitality_meta")
dbutils.widgets.text("app_name", "ridge-shore-hub")
catalog = dbutils.widgets.get("catalog")
schemas = [s.strip() for s in dbutils.widgets.get("schemas").split(",") if s.strip()]
app_name = dbutils.widgets.get("app_name")

# COMMAND ----------

from databricks.sdk import WorkspaceClient

app = WorkspaceClient().apps.get(app_name)
principal = app.service_principal_client_id
print(f"app {app_name}: service principal {principal}")

spark.sql(f"GRANT USE CATALOG ON CATALOG {catalog} TO `{principal}`")
for schema in schemas:
    spark.sql(f"GRANT USE SCHEMA, SELECT ON SCHEMA {catalog}.{schema} TO `{principal}`")
    print(f"granted USE SCHEMA, SELECT on {catalog}.{schema}")
