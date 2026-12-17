-- Silver: booking change events that pass the business rules. Violations are dropped here
-- and kept in quarantine_booking_updates.
CREATE OR REFRESH STREAMING TABLE silver_booking_updates (
  CONSTRAINT check_out_after_check_in EXPECT (check_out > check_in) ON VIOLATION DROP ROW,
  CONSTRAINT positive_amount EXPECT (total_amount > 0) ON VIOLATION DROP ROW,
  CONSTRAINT known_property EXPECT (_known_property) ON VIOLATION DROP ROW,
  CONSTRAINT known_status EXPECT (status IN ('pending', 'confirmed', 'completed', 'cancelled')) ON VIOLATION DROP ROW
)
COMMENT 'Ridge & Shore Stays (fictional) - validated booking change events (check-out after check-in, positive amount, known property, known status). Replayed from the simulated sample.'
TBLPROPERTIES ('quality' = 'silver')
AS SELECT
  booking_update_id, booking_id, user_id, property_id, check_in, check_out, guests_count,
  total_amount, status, created_at, updated_at,
  replay_seq, replay_batch_id, replayed_at, _source_file, _ingested_at,
  _known_property
FROM STREAM(booking_updates_checked);
