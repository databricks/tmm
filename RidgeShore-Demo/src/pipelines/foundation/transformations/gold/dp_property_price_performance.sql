-- Gold data product: realised nightly rate (ADR-equivalent) against base price per property and stay month.
-- Built inside the pipeline so one pipeline update refreshes it. Grain: property_id x stay_month.
-- Current booking versions only (SCD2 __END_AT IS NULL). GBV and booked nights exclude cancelled bookings.
CREATE OR REFRESH MATERIALIZED VIEW dp_property_price_performance
COMMENT 'Ridge & Shore Stays (fictional) - data product: per property and stay month, realised nightly rate (ADR-equivalent) against base price, booked nights, cancellation rate and average review rating. Synthetic data.'
TBLPROPERTIES ('quality' = 'gold')
AS
WITH bookings_current AS (
  SELECT
    property_id,
    TRUNC(check_in, 'MM') AS stay_month,
    status,
    check_in,
    check_out,
    total_amount
  FROM silver_bookings_history
  WHERE __END_AT IS NULL
),
booking_month AS (
  SELECT
    property_id,
    stay_month,
    COUNT(*) AS bookings,
    COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled_bookings,
    SUM(DATEDIFF(check_out, check_in)) FILTER (WHERE status <> 'cancelled') AS booked_nights,
    SUM(total_amount) FILTER (WHERE status <> 'cancelled') AS gross_booking_value
  FROM bookings_current
  GROUP BY property_id, stay_month
),
reviews_current AS (
  SELECT property_id, created_at, rating
  FROM (
    SELECT
      property_id,
      created_at,
      rating,
      is_deleted,
      ROW_NUMBER() OVER (PARTITION BY review_id, booking_id, property_id, user_id, created_at ORDER BY updated_at DESC) AS rn
    FROM ${source_catalog}.${source_schema}.reviews
  )
  WHERE rn = 1 AND NOT is_deleted
),
review_month AS (
  SELECT
    property_id,
    TRUNC(created_at, 'MM') AS review_month,
    COUNT(*) AS review_count,
    AVG(rating) AS avg_review_rating
  FROM reviews_current
  GROUP BY property_id, TRUNC(created_at, 'MM')
)
SELECT
  b.stay_month,
  b.property_id,
  p.destination_id,
  d.destination,
  d.country,
  p.property_type,
  p.base_price,
  b.bookings,
  b.cancelled_bookings,
  ROUND(b.cancelled_bookings / b.bookings, 4) AS cancellation_rate,
  b.booked_nights,
  ROUND(b.gross_booking_value, 2) AS gross_booking_value,
  ROUND(b.gross_booking_value / NULLIF(b.booked_nights, 0), 2) AS adr_equivalent,
  ROUND(b.gross_booking_value / NULLIF(b.booked_nights, 0) / NULLIF(p.base_price, 0) - 1, 4) AS adr_vs_base_price_pct,
  COALESCE(r.review_count, 0) AS review_count,
  ROUND(r.avg_review_rating, 2) AS avg_review_rating
FROM booking_month b
JOIN ${source_catalog}.${source_schema}.properties p
  ON p.property_id = b.property_id
LEFT JOIN ${source_catalog}.${source_schema}.destinations d
  ON d.destination_id = p.destination_id
LEFT JOIN review_month r
  ON r.property_id = b.property_id
 AND r.review_month = b.stay_month;
