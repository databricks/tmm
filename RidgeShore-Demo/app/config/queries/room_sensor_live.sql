-- Room-sensor events streamed through Databricks Zerobus Ingest (synthetic), for the Real-time events panel.
-- One request per poll (about once a second): the newest 60 events, each row carrying the panel's header numbers.
-- Kept light so it answers fast: only the last 15 minutes are scanned, except one count for the whole day,
-- and the property names are joined only onto the 60 rows on screen.
-- :tick is the poll time in ms; it only makes every poll a fresh cache key.
-- @param tick BIGINT = 0
WITH recent AS (
  SELECT event_time, device_id, property_id, room_number, lock_state, presence, changed
  FROM ridge_shore_demo.hospitality_core.zerobus_room_sensor_events
  WHERE event_time > current_timestamp() - INTERVAL 15 MINUTES AND :tick >= 0
),
latest AS (
  SELECT max_by(lock_state, event_time) AS lock_state, max_by(presence, event_time) AS presence
  FROM recent GROUP BY device_id
),
props AS (
  SELECT DISTINCT r.property_id, d.country
  FROM recent r
  JOIN ridge_shore_demo.hospitality.properties p USING (property_id)
  JOIN ridge_shore_demo.hospitality.destinations d ON d.destination_id = p.destination_id
),
stats AS (
  SELECT (SELECT count(*) FROM ridge_shore_demo.hospitality_core.zerobus_room_sensor_events
          WHERE event_time >= date_trunc('DAY', current_timestamp())) AS events_today,
         (SELECT unix_micros(max(event_time)) FROM recent) AS last_event_us,
         (SELECT count(*) FROM recent WHERE event_time > (SELECT max(event_time) FROM recent) - INTERVAL 60 SECONDS) AS events_last_minute,
         (SELECT count(*) FROM latest WHERE lock_state = 'locked' AND presence = 'no_guest') AS rooms_ready,
         (SELECT count(*) FROM latest) AS rooms_reporting,
         (SELECT count(DISTINCT country) FROM props) AS countries,
         (SELECT count(*) FROM props) AS properties
),
feed AS (
  SELECT unix_micros(t.event_time) AS event_us, t.device_id, t.property_id, t.room_number, t.lock_state,
         t.presence, t.changed, p.title, d.destination, d.country
  FROM (SELECT * FROM recent ORDER BY event_time DESC LIMIT 60) t
  JOIN ridge_shore_demo.hospitality.properties p USING (property_id)
  JOIN ridge_shore_demo.hospitality.destinations d ON d.destination_id = p.destination_id
)
SELECT s.*, f.* FROM stats s LEFT JOIN feed f ON true
ORDER BY f.event_us DESC
