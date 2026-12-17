-- Bronze: replayed booking change events, loaded incrementally by Auto Loader from the landing volume.
CREATE OR REFRESH STREAMING TABLE bronze_booking_updates
COMMENT 'Ridge & Shore Stays (fictional) - raw booking change events, loaded by Auto Loader from the landing volume. Replayed from the simulated sample: business dates are historical, _ingested_at is real.'
TBLPROPERTIES ('quality' = 'bronze')
AS SELECT
  *,
  _metadata.file_path AS _source_file,
  current_timestamp() AS _ingested_at
FROM STREAM read_files(
  '${landing_path}',
  format => 'json',
  schemaHints => 'booking_update_id BIGINT, booking_id BIGINT, user_id BIGINT, property_id BIGINT, check_in DATE, check_out DATE, guests_count BIGINT, total_amount DOUBLE, status STRING, created_at TIMESTAMP, updated_at TIMESTAMP, replay_seq BIGINT, replay_defect STRING, replay_batch_id STRING, replayed_at TIMESTAMP'
);
