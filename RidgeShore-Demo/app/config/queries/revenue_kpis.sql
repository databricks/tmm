-- KPI strip: the last 90 days of data (relative to the newest booking date in gold) against the 90 days before.
-- Plain SQL over the gold table the foundation pipeline builds; GBV and booked nights exclude cancelled bookings.
WITH w AS (SELECT max(booking_date) AS e FROM ridge_shore_demo.hospitality_core.gold_booking_kpis_daily),
g AS (
  SELECT k.*, w.e,
         CASE WHEN k.booking_date > date_sub(w.e, 90) THEN 'cur'
              WHEN k.booking_date > date_sub(w.e, 180) THEN 'prev' END AS period
  FROM ridge_shore_demo.hospitality_core.gold_booking_kpis_daily k CROSS JOIN w
)
SELECT
  date_sub(max(e), 89) AS window_start,
  max(e) AS window_end,
  sum(gross_booking_value) FILTER (WHERE period = 'cur') AS gbv,
  sum(gross_booking_value) FILTER (WHERE period = 'prev') AS gbv_prev,
  sum(gross_booking_value) FILTER (WHERE period = 'cur') / nullif(sum(booked_nights) FILTER (WHERE period = 'cur'), 0) AS adr,
  sum(gross_booking_value) FILTER (WHERE period = 'prev') / nullif(sum(booked_nights) FILTER (WHERE period = 'prev'), 0) AS adr_prev,
  sum(booked_nights) FILTER (WHERE period = 'cur') AS nights,
  sum(booked_nights) FILTER (WHERE period = 'prev') AS nights_prev,
  sum(cancelled_bookings) FILTER (WHERE period = 'cur') / nullif(sum(bookings) FILTER (WHERE period = 'cur'), 0) AS cancel_rate,
  sum(cancelled_bookings) FILTER (WHERE period = 'prev') / nullif(sum(bookings) FILTER (WHERE period = 'prev'), 0) AS cancel_rate_prev,
  sum(stay_nights_all_bookings) FILTER (WHERE period = 'cur') / nullif(sum(bookings) FILTER (WHERE period = 'cur'), 0) AS avg_stay,
  sum(stay_nights_all_bookings) FILTER (WHERE period = 'prev') / nullif(sum(bookings) FILTER (WHERE period = 'prev'), 0) AS avg_stay_prev
FROM g
