-- Booking history (SCD type 2): AUTO CDC applies the validated change feed per booking.
-- Current version of a booking: __END_AT IS NULL. The feed is its own source of truth; it is not
-- reconciled with the bookings snapshot table (their latest statuses differ in the sample).
CREATE OR REFRESH STREAMING TABLE silver_bookings_history
COMMENT 'Ridge & Shore Stays (fictional) - booking history (SCD type 2) built by AUTO CDC from the replayed change feed. Current version: __END_AT IS NULL.'
TBLPROPERTIES ('quality' = 'silver');

CREATE FLOW bookings_history_cdc AS AUTO CDC INTO silver_bookings_history
FROM STREAM(silver_booking_updates)
KEYS (booking_id)
SEQUENCE BY STRUCT(updated_at, replay_seq)
COLUMNS booking_id, booking_update_id, user_id, property_id, check_in, check_out, guests_count,
  total_amount, status, created_at, updated_at, replay_seq, replayed_at
STORED AS SCD TYPE 2
TRACK HISTORY ON status, check_in, check_out, guests_count, total_amount;
