-- Data-quality incidents from the foundation pipeline's check job: one row per batch that breached its threshold.
-- Most recent first. failed_rules is a map of rule name to rows failed.
SELECT batch_id,
       detected_at,
       source_table,
       quarantined_rows,
       threshold,
       failed_rules
FROM ridge_shore_demo.hospitality_meta.dq_incidents
ORDER BY detected_at DESC
LIMIT 10
