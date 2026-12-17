-- Gold: additive daily booking measures per destination and property type, from the current
-- booking versions. Ratios (ADR-equivalent, cancellation rate, ALOS, lead time) are computed
-- from these sums in the metric view. GBV and booked nights exclude cancelled bookings.
CREATE OR REFRESH MATERIALIZED VIEW gold_booking_kpis_daily
COMMENT 'Ridge & Shore Stays (fictional) - daily booking measures by booking date, destination and property type (current booking versions). Gross booking value = booked, not cancelled. Historical business dates, replayed from the simulated sample.'
TBLPROPERTIES ('quality' = 'gold')
AS SELECT
  date(b.created_at) AS booking_date,
  d.destination_id,
  d.destination,
  d.country,
  p.property_type,
  count(*) AS bookings,
  count_if(b.status = 'cancelled') AS cancelled_bookings,
  sum(CASE WHEN b.status <> 'cancelled' THEN b.total_amount END) AS gross_booking_value,
  sum(CASE WHEN b.status <> 'cancelled' THEN datediff(b.check_out, b.check_in) END) AS booked_nights,
  sum(datediff(b.check_out, b.check_in)) AS stay_nights_all_bookings,
  sum(datediff(b.check_in, date(b.created_at))) AS lead_time_days_total
FROM silver_bookings_history b
JOIN ${source_catalog}.${source_schema}.properties p ON b.property_id = p.property_id
JOIN ${source_catalog}.${source_schema}.destinations d ON p.destination_id = d.destination_id
WHERE b.__END_AT IS NULL
GROUP BY ALL;
