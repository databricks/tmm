-- Gross booking value per booking month, from gold. Grows with every run of the foundation job.
SELECT date_format(date_trunc('MONTH', booking_date), 'yyyy-MM') AS month,
       sum(gross_booking_value) AS gross_booking_value,
       sum(bookings) AS bookings
FROM ridge_shore_demo.hospitality_core.gold_booking_kpis_daily
GROUP BY 1
ORDER BY 1
