-- Target of upstream_job: 10 measurements per run (long format), appended every 30 minutes.
-- The parameter is called feeds_schema, not schema: a job parameter with the same name as a task parameter overrides it,
-- and the setup job has a job parameter schema (the core schema).
CREATE TABLE IF NOT EXISTS IDENTIFIER(:catalog || '.' || :feeds_schema || '.upstream_data') (
  ts          TIMESTAMP COMMENT 'Run timestamp (UTC), the same for all 10 rows of one run',
  measurement STRING    COMMENT 'Measurement name: measurement_1 .. measurement_10',
  value       DOUBLE    COMMENT 'Random value between 0 and 100 (synthetic)'
) COMMENT 'Synthetic upstream measurements written by the job upstream_job (10 rows per run).';
