-- Streaming table over the synthetic upstream feed: every new measurement row written by upstream_job is picked up incrementally.
CREATE OR REFRESH STREAMING TABLE upstream_data_stream
COMMENT 'Streaming copy of upstream_data (measurement_1 .. measurement_10, written every 30 minutes by upstream_job). Synthetic.'
AS SELECT
  ts,
  measurement,
  value
FROM STREAM(${feeds_catalog}.${feeds_schema}.upstream_data);
