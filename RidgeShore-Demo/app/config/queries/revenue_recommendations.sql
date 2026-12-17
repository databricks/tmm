-- Rule-based price suggestions from the pricing data product built in the foundation pipeline.
-- Suggested price = base price adjusted by half the ADR premium, capped at ±15%, lowered when cancellations run above 25%.
WITH recent AS (
  SELECT property_id, destination, property_type, MAX(base_price) AS base_price,
         SUM(bookings) AS bookings, SUM(cancelled_bookings) AS cancelled,
         SUM(gross_booking_value) / NULLIF(SUM(booked_nights), 0) AS adr,
         AVG(avg_review_rating) AS rating
  FROM ridge_shore_demo.hospitality_core.dp_property_price_performance
  GROUP BY ALL
), scored AS (
  SELECT r.*, p.title,
         r.cancelled / r.bookings AS cancel_rate,
         CASE WHEN r.cancelled / r.bookings > 0.25 THEN -0.10
              ELSE greatest(-0.15, least(0.15, (r.adr / r.base_price - 1) / 2)) END AS adj
  FROM recent r JOIN ridge_shore_demo.hospitality.properties p USING (property_id)
  WHERE r.adr IS NOT NULL
)
SELECT property_id, title, destination, property_type,
       round(base_price) AS current_price,
       round(base_price * (1 + adj)) AS suggested_price,
       round(adj * 100, 1) AS change_pct,
       bookings, round(cancel_rate * 100, 1) AS cancel_rate_pct,
       round(adr) AS adr, round(rating, 1) AS rating
FROM scored
WHERE abs(adj) >= 0.05
ORDER BY abs(adj) * bookings DESC
LIMIT 8
