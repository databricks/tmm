-- Rule inputs for silver and quarantine: one flag per business rule (pipeline-private view).
CREATE TEMPORARY VIEW booking_updates_checked AS
SELECT
  b.*,
  coalesce(b.check_out > b.check_in, false) AS _valid_stay_dates,
  coalesce(b.total_amount > 0, false) AS _positive_amount,
  p.property_id IS NOT NULL AS _known_property,
  coalesce(b.status IN ('pending', 'confirmed', 'completed', 'cancelled'), false) AS _known_status
FROM STREAM(bronze_booking_updates) b
LEFT JOIN ${source_catalog}.${source_schema}.properties p
  ON b.property_id = p.property_id;
