-- One row per destination for the map: where it is (centroid of its properties' coordinates),
-- and demand and price for the last 90 days of data (same window as revenue_demand).
-- LEFT JOIN so every destination appears, also those with no bookings in the window yet.
WITH w AS (SELECT max(booking_date) AS e FROM ridge_shore_demo.hospitality_core.gold_booking_kpis_daily),
b AS (
  SELECT k.destination_id,
         sum(k.bookings) AS bookings,
         sum(k.cancelled_bookings) AS cancelled,
         sum(k.gross_booking_value) AS gbv,
         sum(k.booked_nights) AS nights
  FROM ridge_shore_demo.hospitality_core.gold_booking_kpis_daily k CROSS JOIN w
  WHERE k.booking_date > date_sub(w.e, 90)
  GROUP BY k.destination_id
),
p AS (
  SELECT destination_id,
         count(*) AS properties,
         avg(property_latitude) AS lat,
         avg(property_longitude) AS lon,
         avg(base_price) AS avg_base_price
  FROM ridge_shore_demo.hospitality.properties
  GROUP BY destination_id
)
SELECT d.destination, d.country,
       round(p.lat, 4) AS lat, round(p.lon, 4) AS lon,
       p.properties,
       round(p.avg_base_price) AS avg_base_price,
       coalesce(b.bookings, 0) AS bookings,
       round(b.gbv) AS gbv,
       round(b.gbv / nullif(b.nights, 0)) AS adr,
       round(b.cancelled / nullif(b.bookings, 0) * 100, 1) AS cancel_rate_pct
FROM ridge_shore_demo.hospitality.destinations d
JOIN p USING (destination_id)
LEFT JOIN b USING (destination_id)
ORDER BY bookings DESC
