import { useEffect, useMemo } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import { latLngBounds } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ALPENGLOW_STOPS } from './RidgeLine';
import { fmtMoney, fmtNum, num } from './state';

export type MapRow = {
  destination: string;
  country: string;
  lat: number;
  lon: number;
  properties: number;
  avg_base_price: number;
  bookings: number;
  gbv: number | null;
  adr: number | null;
  cancel_rate_pct: number | null;
};

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** Same ramp as the demand ridge: index 0 = cool shore, 100 = glowing summit. */
function alpenglow(index: number): string {
  const t = Math.max(0, Math.min(1, index / 100));
  const hi = ALPENGLOW_STOPS.findIndex((s) => s.offset >= t);
  if (hi <= 0) return ALPENGLOW_STOPS[0].color;
  const a = ALPENGLOW_STOPS[hi - 1];
  const b = ALPENGLOW_STOPS[hi];
  const f = (t - a.offset) / (b.offset - a.offset);
  const [ca, cb] = [hex(a.color), hex(b.color)];
  return `rgb(${ca.map((v, i) => Math.round(v + (cb[i] - v) * f)).join(',')})`;
}

function FitToPoints({ rows }: { rows: MapRow[] }) {
  const map = useMap();
  useEffect(() => {
    if (rows.length === 0) return;
    const bounds = latLngBounds(rows.map((r) => [r.lat, r.lon] as [number, number]));
    const fit = () => {
      map.invalidateSize();
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 4 });
    };
    fit();
    // Refit when the panel is resized (window resize, side-by-side layout wrapping).
    const ro = new ResizeObserver(fit);
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map, rows]);
  return null;
}

/** Bubble map of all destinations: size = bookings, colour = demand index (100 = busiest market). */
export function DestinationMap({ rows, height = 460 }: { rows: MapRow[]; height?: number }) {
  const max = useMemo(() => Math.max(1, ...rows.map((r) => r.bookings)), [rows]);
  // Draw the biggest bubbles first so small ones stay clickable on top.
  const ordered = useMemo(() => [...rows].sort((a, b) => b.bookings - a.bookings), [rows]);

  return (
    <div
      className="rounded-md overflow-hidden border border-line bg-fog"
      style={{ height }}
      role="group"
      aria-label={`Map of ${rows.length} destinations. Bubble size shows bookings, colour shows the demand index.`}
    >
      <MapContainer center={[25, 10]} zoom={2} minZoom={1} scrollWheelZoom={false} worldCopyJump style={{ height: '100%', width: '100%', background: 'var(--color-fog)' }}>
        {/* Keyless OSM tiles (light use, attribution required). Muted in index.css so the demand colours stand out. */}
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
        />
        <FitToPoints rows={rows} />
        {ordered.map((r) => {
          const empty = r.bookings === 0;
          const index = Math.round((r.bookings / max) * 100);
          const color = empty ? '#5e6e74' : alpenglow(index);
          return (
            <CircleMarker
              key={r.destination}
              center={[r.lat, r.lon]}
              radius={empty ? 4 : 5 + 17 * Math.sqrt(r.bookings / max)}
              pathOptions={{ color: empty ? '#5e6e74' : '#ffffff', weight: empty ? 1.5 : 1, fillColor: color, fillOpacity: empty ? 0 : 0.85 }}
            >
              <Popup>
                <div className="text-sm leading-snug min-w-[11rem]">
                  <div className="font-semibold text-[15px]">{r.destination}</div>
                  <div className="text-slate mb-1.5">{r.country}</div>
                  {empty ? (
                    <div>No bookings in the last 90 days of data.</div>
                  ) : (
                    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5">
                      <dt className="text-slate">Demand index</dt><dd className="text-right font-medium">{index}</dd>
                      <dt className="text-slate">Bookings</dt><dd className="text-right font-medium">{fmtNum(r.bookings)}</dd>
                      <dt className="text-slate">Booking value</dt><dd className="text-right font-medium">{fmtMoney(r.gbv)}</dd>
                      <dt className="text-slate">ADR</dt><dd className="text-right font-medium">{fmtMoney(r.adr)}</dd>
                      <dt className="text-slate">Cancelled</dt><dd className="text-right font-medium">{num(r.cancel_rate_pct) === null ? '—' : `${fmtNum(r.cancel_rate_pct, 1)}%`}</dd>
                    </dl>
                  )}
                  <div className="mt-1.5 pt-1.5 border-t border-line text-slate">
                    {fmtNum(r.properties)} properties, average base price {fmtMoney(r.avg_base_price)}
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
