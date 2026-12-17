-- One row per replayed batch of the booking change feed (written by the job's first task).
SELECT batch_id, replayed_at, events, defects, last_seq
FROM ridge_shore_demo.hospitality_meta.replay_cursor
ORDER BY replayed_at DESC
LIMIT 8
