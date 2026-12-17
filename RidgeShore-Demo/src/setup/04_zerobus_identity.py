# Databricks notebook source
# MAGIC %md
# MAGIC # Zerobus identity
# MAGIC Zerobus authenticates with OAuth M2M (client id and secret of a service principal). This notebook:
# MAGIC 1. creates the service principal `ridge_shore_zerobus_producer` if it does not exist,
# MAGIC 2. creates an OAuth secret for it and stores client id and secret in the secret scope,
# MAGIC 3. grants it the table privileges Zerobus needs (explicit table-level SELECT and MODIFY).
# MAGIC Idempotent: an existing secret in the scope is kept.

# COMMAND ----------

dbutils.widgets.text("catalog", "ridge_shore_demo")
dbutils.widgets.text("schema", "hospitality_core")
dbutils.widgets.text("secret_scope", "ridge_shore_zerobus")
catalog = dbutils.widgets.get("catalog")
schema = dbutils.widgets.get("schema")
scope = dbutils.widgets.get("secret_scope")
table = f"{catalog}.{schema}.zerobus_room_sensor_events"
SP_NAME = "ridge_shore_zerobus_producer"

# COMMAND ----------

from databricks.sdk import WorkspaceClient
from databricks.sdk.service.iam import ServicePrincipal

w = WorkspaceClient()
found = [sp for sp in w.service_principals.list(filter=f'displayName eq "{SP_NAME}"')]
sp = found[0] if found else w.service_principals.create(display_name=SP_NAME, active=True)
client_id = sp.application_id
print("service principal:", SP_NAME, client_id)

existing = {s.key for s in w.secrets.list_secrets(scope)}
if {"client_id", "client_secret"} <= existing:
    print("secret already stored in scope", scope)
else:
    secret = w.service_principal_secrets_proxy.create(service_principal_id=int(sp.id))
    w.secrets.put_secret(scope=scope, key="client_id", string_value=client_id)
    w.secrets.put_secret(scope=scope, key="client_secret", string_value=secret.secret)
    print("secret created and stored in scope", scope)

# COMMAND ----------

for stmt in [
    f"GRANT USE CATALOG ON CATALOG {catalog} TO `{client_id}`",
    f"GRANT USE SCHEMA ON SCHEMA {catalog}.{schema} TO `{client_id}`",
    f"GRANT SELECT, MODIFY ON TABLE {table} TO `{client_id}`",
]:
    spark.sql(stmt)
    print(stmt)
