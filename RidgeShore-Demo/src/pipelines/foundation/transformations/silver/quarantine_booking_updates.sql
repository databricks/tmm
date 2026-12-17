-- Quarantine: the events silver drops, with the rules each one failed, so they can be fixed and replayed.
CREATE OR REFRESH STREAMING TABLE quarantine_booking_updates
COMMENT 'Ridge & Shore Stays (fictional) - booking change events that failed a business rule, with failed_rules. replay_defect marks the labelled synthetic defects; NULL means the defect is native to the sample.'
TBLPROPERTIES ('quality' = 'quarantine')
AS SELECT
  booking_update_id, booking_id, user_id, property_id, check_in, check_out, guests_count,
  total_amount, status, created_at, updated_at,
  replay_seq, replay_defect, replay_batch_id, replayed_at, _source_file, _ingested_at,
  filter(array(
    CASE WHEN NOT _valid_stay_dates THEN 'check_out_after_check_in' END,
    CASE WHEN NOT _positive_amount THEN 'positive_amount' END,
    CASE WHEN NOT _known_property THEN 'known_property' END,
    CASE WHEN NOT _known_status THEN 'known_status' END
  ), r -> r IS NOT NULL) AS failed_rules
FROM STREAM(booking_updates_checked)
WHERE NOT (_valid_stay_dates AND _positive_amount AND _known_property AND _known_status);
