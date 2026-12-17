-- Operational metadata tables. The job's tasks also create them if missing (same DDL); creating them here
-- means the app can read them from the first minute, before any batch breached the quarantine threshold.
CREATE TABLE IF NOT EXISTS IDENTIFIER(:catalog || '.' || :meta_schema || '.replay_cursor') (
  stream STRING, last_seq BIGINT, batch_id STRING, events BIGINT, defects BIGINT, file_path STRING, replayed_at TIMESTAMP)
COMMENT 'Ridge & Shore Stays (fictional) - replay cursor: one row per replayed batch of the booking change feed.';

CREATE TABLE IF NOT EXISTS IDENTIFIER(:catalog || '.' || :meta_schema || '.dq_incidents') (
  detected_at TIMESTAMP, source_table STRING, batch_id STRING, quarantined_rows BIGINT, threshold BIGINT,
  failed_rules MAP<STRING, BIGINT>)
COMMENT 'Ridge & Shore Stays (fictional) - data-quality incidents raised by the foundation refresh job.';
