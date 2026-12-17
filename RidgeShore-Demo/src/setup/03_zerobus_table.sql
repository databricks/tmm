-- Zerobus Ingest target for simulated smart-lock and room-presence events (live panel in the app).
CREATE TABLE IF NOT EXISTS IDENTIFIER(:catalog || '.' || :schema || '.zerobus_room_sensor_events') (
  event_time   TIMESTAMP COMMENT 'Event time at the sensor (UTC)',
  property_id  BIGINT    COMMENT 'Property id from hospitality.properties',
  room_number  STRING    COMMENT 'Simulated room number (floor + room)',
  device_id    STRING    COMMENT 'Simulated sensor id',
  lock_state   STRING    COMMENT 'Smart lock: locked | unlocked',
  presence     STRING    COMMENT 'Room sensor: guest | no_guest',
  changed      STRING    COMMENT 'What changed in this event: lock | sensor | heartbeat',
  is_synthetic BOOLEAN   COMMENT 'Always TRUE: simulated events',
  ingested_via STRING    COMMENT 'Always zerobus'
) COMMENT 'Simulated room-sensor events streamed through Databricks Zerobus Ingest (synthetic).';
