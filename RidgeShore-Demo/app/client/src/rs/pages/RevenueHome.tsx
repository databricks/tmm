import { useMemo, useState } from 'react';
import { useAnalyticsQuery } from '@databricks/appkit-ui/react';
import { ShieldCheck } from 'lucide-react';
import { AlpenglowLegend, RidgeLine } from '../components/RidgeLine';
import { ScatterPlot } from '../components/charts';
import { DestinationMap, type MapRow } from '../components/DestinationMap';
import { PageHeader, Panel, Source, Stat } from '../components/ui';
import { Loading, QueryState, fmtMoney, fmtNum, num, pctChange } from '../components/state';
import { DESTINATION_ORDER } from '../config';

const fmtDay = (v: unknown) => new Date(String(v)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Revenue Command Center: demand by destination, KPIs against the 90 days before, monthly trend, price suggestions. */
export function RevenueHome() {
  const none = useMemo(() => ({}), []);
  const kpis = useAnalyticsQuery('revenue_kpis', none);
  const demand = useAnalyticsQuery('revenue_demand', none);
  const months = useAnalyticsQuery('revenue_by_month', none);
  const recs = useAnalyticsQuery('revenue_recommendations', none);
  const scatter = useAnalyticsQuery('revenue_scatter', none);
  const mapQuery = useAnalyticsQuery('revenue_map', none);
  const mapRows = useMemo<MapRow[]>(
    () =>
      (mapQuery.data ?? [])
        .map((r) => ({
          destination: r.destination,
          country: r.country,
          lat: Number(r.lat),
          lon: Number(r.lon),
          properties: Number(r.properties),
          avg_base_price: Number(r.avg_base_price),
          bookings: Number(r.bookings),
          gbv: num(r.gbv),
          adr: num(r.adr),
          cancel_rate_pct: num(r.cancel_rate_pct),
        }))
        .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lon)),
    [mapQuery.data],
  );
  const k = kpis.data?.[0];
  const hasData = !!k && num(k.gbv) !== null;

  // ---- Demand index by destination: west to east, 100 = busiest market
  const ridge = useMemo(() => {
    const byName = new Map((demand.data ?? []).map((r) => [String(r.destination), num(r.bookings) ?? 0]));
    const max = Math.max(1, ...byName.values());
    return DESTINATION_ORDER.map((d) => {
      const bookings = byName.get(d) ?? 0;
      const value = Math.round((bookings / max) * 100);
      return { label: d, value, tip: `${d}: ${fmtNum(bookings)} bookings (index ${value})` };
    });
  }, [demand.data]);
  const peaks = useMemo(
    () => [...ridge.map((p, i) => [p.value, i] as const)].sort((a, b) => b[0] - a[0]).slice(0, 4).map(([, i]) => i),
    [ridge],
  );
  const [sel, setSel] = useState<number | null>(null);
  const selected = sel ?? peaks[0] ?? 0;
  const d = ridge[selected];
  const anyDemand = ridge.some((p) => p.value > 0);

  const tiles = hasData && k
    ? [
        { label: 'Gross booking value', value: fmtMoney(k.gbv), delta: pctChange(k.gbv, k.gbv_prev), goodWhenUp: true, note: 'Booked, not cancelled' },
        { label: 'ADR equivalent', value: fmtMoney(k.adr, 0), delta: pctChange(k.adr, k.adr_prev), goodWhenUp: true, note: 'Per booked night' },
        { label: 'Booked nights', value: fmtNum(k.nights), delta: pctChange(k.nights, k.nights_prev), goodWhenUp: true },
        { label: 'Cancellation rate', value: `${((num(k.cancel_rate) ?? 0) * 100).toFixed(1)}%`, delta: pctChange(k.cancel_rate, k.cancel_rate_prev), goodWhenUp: false },
        { label: 'Average stay', value: `${fmtNum(k.avg_stay, 1)} nights`, delta: pctChange(k.avg_stay, k.avg_stay_prev), goodWhenUp: true },
      ]
    : [];

  const monthPoints = (months.data ?? []).map((r) => ({
    label: String(r.month),
    value: num(r.gross_booking_value) ?? 0,
    tip: `${r.month}: ${fmtMoney(r.gross_booking_value)} from ${fmtNum(r.bookings)} bookings`,
  }));

  const points = (scatter.data ?? [])
    .map((r) => ({ name: String(r.title), price: num(r.price), rating: num(r.rating) }))
    .filter((p): p is { name: string; price: number; rating: number } => p.price !== null && p.rating !== null);
  const prices = points.map((p) => p.price).sort((a, b) => a - b);
  const median = prices.length ? prices[Math.floor(prices.length / 2)] : 0;
  const GOOD = 4;
  const group = (p: { price: number; rating: number }) =>
    p.rating >= GOOD ? (p.price < median ? 'raise' : 'premium') : (p.price >= median ? 'risk' : 'value');

  return (
    <>
      <PageHeader
        title={k && hasData ? `Revenue, ${fmtDay(k.window_start)} – ${fmtDay(k.window_end)}` : 'Revenue'}
        subtitle="Demand, price and guest sentiment across all 42 destinations, from the gold tables of the foundation pipeline. Change against the 90 days before. Every job run replays more bookings, so the picture fills in."
      />

      <section className="bg-paper rounded-lg border border-line overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-4 px-6 pt-5">
          <div>
            <h2 className="text-[15px] font-semibold">Demand index by destination</h2>
            <p className="text-sm text-slate">Bookings made in the period, 100 = busiest market. Select a peak.</p>
          </div>
          {d && anyDemand && (
            <div className="text-right">
              <div className="text-sm text-slate">{d.label}</div>
              <div className="text-3xl font-semibold tracking-tight">{d.value}</div>
            </div>
          )}
        </div>
        <div className="px-2 pt-2">
          {demand.loading && !demand.data ? (
            <div className="px-4 pb-4"><Loading h="h-32" /></div>
          ) : anyDemand ? (
            <RidgeLine
              points={ridge}
              labelled={peaks}
              selected={selected}
              onSelect={setSel}
              ticks
              scale="alpenglow"
              threshold={80}
              thresholdLabel="Hottest markets: pricing opportunity"
              ariaLabel="Demand index for 42 destinations. Markets above 80 are the hottest."
            />
          ) : <p className="px-4 pb-4 text-sm text-slate">No bookings in gold yet. Run the foundation job on the Real-time Events page.</p>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 pb-3">
          <p className="text-xs text-slate">
            42 destinations, ordered by region (Rockies → Europe → Middle East → Asia → Pacific). The line joins neighbouring destinations; only the points carry data.
          </p>
          <AlpenglowLegend />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 border-t border-line bg-fog/50">
          <Source>hospitality_core.gold_booking_kpis_daily, bookings by destination, last 90 days of data</Source>
        </div>
      </section>

      <Panel
        className="mt-5"
        title="Where we operate"
        action={<span className="text-sm text-slate">{mapRows.length} destinations, last 90 days against the 90 days before</span>}
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0">
            <QueryState loading={mapQuery.loading} error={mapQuery.error} data={mapRows} h="h-[340px]" empty="No destination locations found.">
              {(rows) => (
                <>
                  <DestinationMap rows={rows} height={340} />
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                    <p className="text-xs text-slate">
                      Bubble size = bookings, colour = demand index (same scale as above). Hollow dot = no bookings in the window. Click a bubble for details.
                    </p>
                    <AlpenglowLegend />
                  </div>
                </>
              )}
            </QueryState>
          </div>
          <div className="min-w-0 flex flex-col">
            <div className="grid grid-cols-2 flex-1 rounded-md border border-line divide-x divide-y divide-line [&>*:nth-child(2n+1):last-child]:col-span-2">
              {tiles.length === 0
                ? Array.from({ length: 5 }, (_, i) => <div key={i} className="px-4 py-4"><Loading h="h-14" /></div>)
                : tiles.map((t) => <div key={t.label} className="px-4 py-4"><Stat {...t} /></div>)}
            </div>
            <div className="mt-3 flex items-start gap-2">
              <ShieldCheck size={14} className="text-tide mt-0.5 shrink-0" />
              <Source>hospitality_core.gold_booking_kpis_daily (booked, not cancelled)</Source>
            </div>
          </div>
        </div>
        <div className="mt-3"><Source>map position = centre of each destination&apos;s property coordinates in hospitality.properties</Source></div>
      </Panel>

      <Panel className="mt-5" title="Gross booking value by month">
        {months.loading && !months.data ? <Loading h="h-32" /> : monthPoints.length > 1 ? (
          <RidgeLine points={monthPoints} ariaLabel="Gross booking value by month" height={160} ticks />
        ) : <p className="text-sm text-slate">Not enough months yet. Each job run replays the next slice of the booking feed.</p>}
        <div className="mt-3"><Source>hospitality_core.gold_booking_kpis_daily</Source></div>
      </Panel>

      <Panel className="mt-5" title="Price recommendations" action={<span className="text-sm text-slate">Rule-based, for review</span>}>
        <QueryState loading={recs.loading} error={recs.error} data={recs.data} h="h-40" empty="No price suggestion yet: no property is more than 5% away from its base price.">
          {(rows) => (
            <table className="w-full text-sm">
              <thead className="text-left text-slate">
                <tr className="border-b border-line">
                  <th className="font-medium pb-2.5">Property</th>
                  <th className="font-medium pb-2.5 text-right">Now</th>
                  <th className="font-medium pb-2.5 text-right">Suggested</th>
                  <th className="font-medium pb-2.5 text-right">Bookings</th>
                  <th className="font-medium pb-2.5 text-right">Cancelled</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const up = Number(r.suggested_price) > Number(r.current_price);
                  return (
                    <tr key={String(r.property_id)} className="border-b border-line last:border-0">
                      <td className="py-3">
                        <div className="font-medium">{r.title}</div>
                        <div className="text-xs text-slate">#{r.property_id}, {r.property_type}, {r.destination}</div>
                      </td>
                      <td className="py-3 text-right">${fmtNum(r.current_price)}</td>
                      <td className={`py-3 text-right font-semibold ${up ? 'text-tide' : 'text-glow'}`}>${fmtNum(r.suggested_price)}</td>
                      <td className="py-3 text-right">{fmtNum(r.bookings)}</td>
                      <td className="py-3 text-right">{fmtNum(r.cancel_rate_pct, 1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </QueryState>
        <div className="mt-4"><Source>data product dp_property_price_performance. Suggested price = base price adjusted by half the ADR premium, capped at ±15%</Source></div>
      </Panel>

      <Panel className="mt-5" title="Price against guest rating" action={<span className="text-sm text-slate">Where price and guest experience are out of line</span>}>
        <QueryState loading={scatter.loading} error={scatter.error} data={scatter.data} h="h-64">
          {() => (
            <ScatterPlot
              points={points.map((p) => ({ x: p.price, y: p.rating, label: p.name, highlight: false, group: group(p) }))}
              xLabel="Nightly base price" yLabel="Guest rating" yDomain={[2.5, 5]} height={290} ariaLabel="Price against guest rating per property, grouped by quadrant"
              xRef={median} xRefLabel={`median price $${Math.round(median)}`} yRef={GOOD} yRefLabel={`rating ${GOOD}.0`}
              groups={[
                { key: 'raise', label: 'Room to raise', fill: 'var(--color-tide)', stroke: 'var(--color-tide)', note: 'guests rate it highly, priced below the median: test a higher rate' },
                { key: 'premium', label: 'Premium, earned', fill: 'var(--color-ink-2)', stroke: 'var(--color-ink-2)', note: 'high price and high rating: protect the experience' },
                { key: 'value', label: 'Value', fill: 'var(--color-mist)', stroke: 'var(--color-slate)', note: 'lower price, lower rating: fix the stay before the price' },
                { key: 'risk', label: 'At risk', fill: 'var(--color-glow)', stroke: 'var(--color-glow)', note: 'priced above the median, rated below 4: cancellations and churn risk' },
              ]}
            />
          )}
        </QueryState>
        <div className="mt-2"><Source>properties.base_price and the average rating of reviews. Lines: median base price and a 4.0 rating</Source></div>
      </Panel>
    </>
  );
}
