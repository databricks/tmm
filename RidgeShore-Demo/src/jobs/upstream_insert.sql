-- SQL task of upstream_job: append one row per measurement (measurement_1 .. measurement_10)
-- with the current timestamp and a random value. The table is created by the setup job (task upstream_table).
INSERT INTO IDENTIFIER(:catalog || '.' || :schema || '.upstream_data')
SELECT
  current_timestamp()           AS ts,
  concat('measurement_', n)     AS measurement,
  round(rand() * 100, 3)        AS value
FROM (SELECT explode(sequence(1, 10)) AS n);
