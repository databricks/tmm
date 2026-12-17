-- Row counts of what the job produced: the proof that the pipeline ran.
SELECT 'bronze_booking_updates' AS asset, count(*) AS row_count FROM ridge_shore_demo.hospitality_core.bronze_booking_updates
UNION ALL SELECT 'silver_booking_updates', count(*) FROM ridge_shore_demo.hospitality_core.silver_booking_updates
UNION ALL SELECT 'quarantine_booking_updates', count(*) FROM ridge_shore_demo.hospitality_core.quarantine_booking_updates
UNION ALL SELECT 'gold_booking_kpis_daily', count(*) FROM ridge_shore_demo.hospitality_core.gold_booking_kpis_daily
UNION ALL SELECT 'dp_property_price_performance', count(*) FROM ridge_shore_demo.hospitality_core.dp_property_price_performance
