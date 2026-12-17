-- Statistics per measurement: how many values were received and their smallest and largest value.
CREATE OR REFRESH MATERIALIZED VIEW upstream_data_stats
COMMENT 'Count, min and max of the values per measurement, aggregated from upstream_data_stream. Synthetic.'
AS SELECT
  measurement,
  count(*)    AS value_count,
  min(value)  AS min_value,
  max(value)  AS max_value
FROM upstream_data_stream
GROUP BY measurement;
