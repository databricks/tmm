import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAnalyticsQuery } from '@databricks/appkit-ui/react';
import { sql } from '@databricks/appkit-ui/js';
import { Lock, LockOpen, User, UserRoundX } from 'lucide-react';
import { Pill, Source } from './ui';
import { fmtNum, num } from './state';

/** Smart-lock and presence events streamed through Databricks Zerobus Ingest (synthetic). */

const POLL_MS = 1000;
const ROW_H = 44;
const MAX_ROWS = 12;
const SHOW_EVERY_MS = 380;     // the list shows an even sample of each poll's events; the stats count all of them

type FeedRow = {
  key: string; eventUs: number; propertyId: number; title: string; destination: string; country: string;
  room: string; locked: boolean; guest: boolean; changed: string; blinkDelay?: string;
};

const fmtTime = (us: number) => new Date(us / 1000).toLocaleTimeString('en-GB', { hour12: false });

// Each poll waits for its own answer (about 3 s on the SQL warehouse for this streaming table), so
// POLLERS staggered polls together refresh the panel about once a second, always with real rows.
const POLLERS = 3;
const STAGGER_MS = 1200;

function useStaggeredPoll(offsetMs: number) {
  // Self-paced: the next poll starts only after this one has answered, and no sooner than POLL_MS after it
  // started; the first wait adds offsetMs so the pollers interleave. The tick makes every poll a fresh cache key.
  const [tick, setTick] = useState(() => Date.now());
  const [cadenceMs, setCadenceMs] = useState<number | null>(null);
  const first = useRef(true);
  const live = useAnalyticsQuery('room_sensor_live', useMemo(() => ({ tick: sql.bigint(String(tick)) }), [tick]));
  const answered = !live.loading && (live.data !== null || live.error !== null);
  useEffect(() => {
    if (!answered) return;
    const extra = first.current ? offsetMs : 0;
    first.current = false;
    const t = window.setTimeout(() => {
      const next = Date.now();
      if (!extra) setCadenceMs((c) => (c === null ? next - tick : Math.round(c * 0.7 + (next - tick) * 0.3)));
      setTick(next);
    }, Math.max(0, POLL_MS - (Date.now() - tick)) + extra);
    return () => window.clearTimeout(t);
  }, [answered, tick, offsetMs]);
  return { data: live.data, error: live.error, cadenceMs };
}

type LiveRows = ReturnType<typeof useStaggeredPoll>['data'];

export function RoomSensorsPanel() {
  const p0 = useStaggeredPoll(0);
  const p1 = useStaggeredPoll(STAGGER_MS);
  const p2 = useStaggeredPoll(2 * STAGGER_MS);

  // The newest answer of the three wins (by its newest event), so the panel never steps back in time.
  // Each poller's answers only move forward, so the newest of the three never steps back either.
  const liveData = useMemo(() => {
    let best: LiveRows = null;
    for (const d of [p0.data, p1.data, p2.data]) {
      if (d && (!best || (num(d[0]?.last_event_us) ?? 0) > (num(best[0]?.last_event_us) ?? 0))) best = d;
    }
    return best;
  }, [p0.data, p1.data, p2.data]);
  const liveError = liveData ? null : (p0.error ?? p1.error ?? p2.error);
  const cadences = [p0.cadenceMs, p1.cadenceMs, p2.cadenceMs].filter((c): c is number => c !== null);
  const cadenceMs = cadences.length ? Math.round(cadences.reduce((a, b) => a + b, 0) / cadences.length / POLLERS) : null;
  const cadence = useRef(POLL_MS);
  useEffect(() => { if (cadenceMs) cadence.current = cadenceMs; }, [cadenceMs]);

  // Keep the last good stats so the numbers do not flicker while a poll is in flight.
  const [stats, setStats] = useState<Record<string, unknown> | null>(null);
  const latestStats = liveData?.[0];
  if (latestStats && latestStats !== stats) setStats(latestStats);

  // New rows go into a queue; a drip loop moves them onto the screen one by one.
  // Zerobus commits rows to the table in batches every few seconds. arrival = the measured gap between
  // batches; each batch is spread over that gap, so a row slides in about every SHOW_EVERY_MS.
  const seen = useRef<Set<string>>(new Set());
  const queue = useRef<FeedRow[]>([]);
  const arrival = useRef(POLL_MS);
  const lastArrival = useRef(0);
  useEffect(() => {
    if (!liveData) return;
    const fresh: FeedRow[] = [];
    for (const r of liveData) {
      if (r.device_id === null) continue;   // stats-only row when there are no events today
      const key = `${r.device_id}|${r.event_us}|${r.changed}`;
      if (seen.current.has(key)) continue;
      seen.current.add(key);
      fresh.push({
        key, eventUs: num(r.event_us) ?? 0, propertyId: num(r.property_id) ?? 0, title: r.title,
        destination: r.destination, country: r.country, room: r.room_number,
        locked: r.lock_state === 'locked', guest: r.presence === 'guest', changed: r.changed,
      });
    }
    if (seen.current.size > 2000) seen.current = new Set([...seen.current].slice(-600));
    fresh.sort((a, b) => a.eventUs - b.eventUs);
    if (fresh.length) {
      const now = Date.now();
      if (lastArrival.current) arrival.current = Math.round(arrival.current * 0.6 + Math.min(10000, now - lastArrival.current) * 0.4);
      lastArrival.current = now;
    }
    // Even sample across the batch, so the times on screen advance steadily instead of in bursts.
    const spread = Math.max(cadence.current, arrival.current);
    const k = Math.max(3, Math.min(14, Math.round(spread / SHOW_EVERY_MS)));
    const sample = fresh.length <= k ? fresh : Array.from({ length: k }, (_, i) => fresh[Math.floor(((i + 1) * fresh.length) / k) - 1]);
    queue.current = [...queue.current, ...sample].slice(-2 * k);
  }, [liveData]);

  const [rows, setRows] = useState<FeedRow[]>([]);
  const [shift, setShift] = useState({ n: 0, ms: 400 });
  useEffect(() => {
    let timer = 0;
    const step = () => {
      const pending = queue.current.length;
      const ms = Math.min(800, Math.max(240, Math.max(cadence.current, arrival.current) / Math.max(1, pending)));
      const next = queue.current.shift();
      if (next) {
        // Start every blink in phase with the wall clock so all "Ready" pills blink together.
        next.blinkDelay = `-${Date.now() % 1400}ms`;
        setRows((cur) => [next, ...cur].slice(0, MAX_ROWS + 1));
        setShift((s) => ({ n: s.n + 1, ms }));
      }
      timer = window.setTimeout(step, next ? ms : 200);
    };
    step();
    return () => window.clearTimeout(timer);
  }, []);

  // Smooth scroll: after a row is prepended, the list starts one row up and glides down into place.
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!shift.n || !list.current) return;
    list.current.animate(
      [{ transform: `translateY(-${ROW_H}px)` }, { transform: 'translateY(0)' }],
      { duration: shift.ms, easing: queue.current.length > 1 ? 'linear' : 'cubic-bezier(.25,.8,.25,1)' },
    );
  }, [shift]);

  // Between batches the counter moves on at the measured rate, so it ticks every second; at each batch it
  // lands on the real count again (the extrapolation runs from the newest committed event, capped at 10 s).
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setClock(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);
  const lastUs = num(stats?.last_event_us);
  const perSecond = (num(stats?.events_last_minute) ?? 0) / 60;
  const sinceLast = lastUs ? Math.min(10, Math.max(0, (clock - lastUs / 1000) / 1000)) : 0;
  const eventsToday = stats ? Math.floor((num(stats.events_today) ?? 0) + perSecond * sinceLast) : null;
  const shownUs = rows[0]?.eventUs ?? lastUs;

  return (
    <section className="bg-paper rounded-lg border border-line overflow-hidden" aria-label="Room sensor events streamed through Databricks Zerobus Ingest">
      <header className="flex flex-wrap items-baseline justify-between gap-4 px-5 pt-4 pb-3 border-b border-line">
        <h2 className="text-[15px] font-semibold">
          Room sensors · Databricks Zerobus Ingest
          <span className="ml-2 font-normal text-[13px] text-slate">Smart locks and presence sensors, streamed straight into a Delta table</span>
        </h2>
        <div className="flex items-center gap-2">
          <Pill tone="slate">{cadenceMs ? `Refreshes every ${(cadenceMs / 1000).toFixed(1)} s` : 'Connecting…'}</Pill>
          {stats && <Pill tone="tide"><span className="rs-live-dot" aria-hidden />Live</Pill>}
        </div>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-5 border-b border-line">
        <Stat label="Events today" value={eventsToday === null ? '—' : fmtNum(eventsToday)} />
        <Stat label="Events per minute" value={stats ? fmtNum(stats.events_last_minute) : '—'} />
        <Stat label="Countries" value={fmtNum(stats?.countries)} note={stats ? `${fmtNum(stats.properties)} properties` : undefined} />
        <Stat label="Rooms ready for service" value={fmtNum(stats?.rooms_ready)} note={stats ? `of ${fmtNum(stats.rooms_reporting)} rooms reporting` : undefined} accent />
        <Stat label="Last event" value={shownUs ? fmtTime(shownUs) : '—'} />
      </div>

      <div className="grid grid-cols-[96px_minmax(0,1.6fr)_minmax(0,1fr)_64px_128px_150px_170px] gap-x-4 px-5 py-2.5 text-sm text-slate border-b border-line">
        <div>Time</div><div>Property</div><div>Location</div><div>Room</div><div>Smart lock</div><div>Room sensor</div><div>Room service</div>
      </div>
      <div className="relative overflow-hidden" style={{ height: ROW_H * MAX_ROWS }}>
        {rows.length === 0 && (
          <p className="px-5 py-4 text-sm text-slate">
            {liveError ? `Could not load events: ${liveError}` : !stats ? 'Connecting…' : 'No events in the last 15 minutes. Start the producer: databricks bundle run zerobus_producer'}
          </p>
        )}
        <div ref={list} className="will-change-transform">
          {rows.map((r, i) => <EventRow key={r.key} r={r} fresh={i === 0} />)}
        </div>
      </div>

      <div className="flex flex-wrap justify-between gap-4 px-5 py-3 border-t border-line bg-fog/50">
        <Source>hospitality_core.zerobus_room_sensor_events (synthetic events; real properties, simulated rooms)</Source>
        <span className="text-xs text-slate">Ready for service: lock locked and no guest in the room. The list shows a sample of the newest events.</span>
      </div>
    </section>
  );
}

function Stat({ label, value, note, accent }: { label: string; value: string; note?: string; accent?: boolean }) {
  return (
    <div className="px-5 py-3.5 border-line [&:not(:first-child)]:md:border-l">
      <div className="text-sm text-slate">{label}</div>
      <div className={`mt-0.5 text-2xl font-semibold tracking-tight ${accent ? 'text-tide' : ''}`}>{value}</div>
      {note && <div className="text-xs text-slate">{note}</div>}
    </div>
  );
}

function EventRow({ r, fresh }: { r: FeedRow; fresh: boolean }) {
  const ready = r.locked && !r.guest;
  return (
    <div
      className={`grid grid-cols-[96px_minmax(0,1.6fr)_minmax(0,1fr)_64px_128px_150px_170px] gap-x-4 items-center px-5 text-sm border-b border-line ${fresh ? 'rs-row-new' : ''}`}
      style={{ height: ROW_H }}
    >
      <div className="font-mono text-[13px] text-slate tabular-nums">{fmtTime(r.eventUs)}</div>
      <div className="truncate"><span className="font-mono text-xs text-slate mr-2">{r.propertyId}</span>{r.title}</div>
      <div className="truncate text-ink-2">{r.destination}, {r.country}</div>
      <div className="font-mono text-[13px]">{r.room}</div>
      <div className={`inline-flex items-center gap-1.5 ${r.changed === 'lock' ? 'font-semibold' : 'text-slate'}`}>
        {r.locked ? <Lock size={15} aria-hidden /> : <LockOpen size={15} aria-hidden />}{r.locked ? 'Locked' : 'Unlocked'}
      </div>
      <div className={`inline-flex items-center gap-1.5 ${r.changed === 'sensor' ? 'font-semibold' : 'text-slate'}`}>
        {r.guest ? <User size={15} aria-hidden /> : <UserRoundX size={15} aria-hidden />}{r.guest ? 'Guest present' : 'No guest'}
      </div>
      <div>
        {ready
          ? <span className="rs-ready inline-flex items-center gap-1.5 rounded-full bg-tide-soft text-tide px-2.5 py-0.5 text-xs font-semibold" style={{ animationDelay: r.blinkDelay }}>
              <span className="size-1.5 rounded-full bg-tide" aria-hidden />Ready for service
            </span>
          : <span className="text-slate">–</span>}
      </div>
    </div>
  );
}
