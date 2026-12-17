-- Demand by destination: bookings made in the last 90 days of data (relative to the newest booking date in gold).
SELECT destination, sum(bookings) AS bookings
FROM ridge_shore_demo.hospitality_core.gold_booking_kpis_daily
WHERE booking_date > date_sub((SELECT max(booking_date) FROM ridge_shore_demo.hospitality_core.gold_booking_kpis_daily), 90)
GROUP BY destination
