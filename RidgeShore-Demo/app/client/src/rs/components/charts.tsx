// Dependency-free SVG charts in the Ridge & Shore style (the Apps npm proxy lacks recharts' dependencies).

type Series = { key: string; label: string; color: string };
const AXIS = 'var(--color-slate)';
const GRID = 'var(--color-line)';

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p) * p;
}
const ticks = (max: number, n = 4) => Array.from({ length: n + 1 }, (_, i) => (max / n) * i);
/** Whole-number axis for counts: step 1, 2, 5, 10 … so labels never show 0.8 or 2.3. */
function intAxis(rawMax: number) {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  const step = steps.find((st) => rawMax / st <= 5) ?? Math.ceil(rawMax / 5);
  const max = Math.max(step, Math.ceil(rawMax / step) * step);
  return { max, ticks: Array.from({ length: max / step + 1 }, (_, i) => i * step) };
}
const fmt = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}K` : Number.isInteger(v) ? String(v) : v.toFixed(1));

function Legend({ series }: { series: Series[] }) {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-slate mt-1">
      {series.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </div>
  );
}

/** Stacked bars over a categorical x axis. */
export function StackedBars({ data, x, series, height = 180, ariaLabel, width = 600, barRatio = 0.62, integer = false, labelEvery = 1, showLegend = true }: {
  data: Record<string, unknown>[]; x: string; series: Series[]; height?: number; ariaLabel: string; width?: number; barRatio?: number; integer?: boolean; labelEvery?: number; showLegend?: boolean;
}) {
  const W = width, H = height, L = 34, B = 22, T = 8;
  const totals = data.map((d) => series.reduce((s, se) => s + (Number(d[se.key]) || 0), 0));
  const ax = integer ? intAxis(Math.max(1, ...totals)) : null;
  const max = ax ? ax.max : niceMax(Math.max(0, ...totals));
  const bw = Math.min(46, ((W - L) / Math.max(1, data.length)) * barRatio);
  const step = (W - L) / Math.max(1, data.length);
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={ariaLabel}>
        {(ax ? ax.ticks : ticks(max)).map((t) => (
          <g key={t}>
            <line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke={GRID} strokeDasharray="2 4" />
            <text x={L - 6} y={y(t) + 4} fontSize="11" textAnchor="end" fill={AXIS}>{fmt(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          let acc = 0;
          const cx = L + step * i + step / 2;
          return (
            <g key={i}>
              {series.map((se) => {
                const v = Number(d[se.key]) || 0;
                const y0 = y(acc), y1 = y(acc + v);
                acc += v;
                return v > 0 ? (
                  <rect key={se.key} x={cx - bw / 2} y={y1} width={bw} height={Math.max(0, y0 - y1)} fill={se.color}>
                    <title>{`${String(d[x])}: ${se.label} ${fmt(v)}`}</title>
                  </rect>
                ) : null;
              })}
              {i % labelEvery === 0 && <text x={cx} y={H - 6} fontSize="11" textAnchor="middle" fill={AXIS}>{String(d[x])}</text>}
            </g>
          );
        })}
      </svg>
      {showLegend && <Legend series={series} />}
    </div>
  );
}

/** Bars (left axis) with a line (right axis) over a categorical x axis. */
export function BarLine({ data, x, bar, line, height = 240, ariaLabel }: {
  data: Record<string, unknown>[]; x: string; bar: Series; line: Series; height?: number; ariaLabel: string;
}) {
  const W = 600, H = height, L = 34, R = 44, B = 22, T = 8;
  const bmax = niceMax(Math.max(0, ...data.map((d) => Number(d[bar.key]) || 0)));
  const lvals = data.map((d) => (d[line.key] === null || d[line.key] === undefined ? null : Number(d[line.key])));
  const lmax = niceMax(Math.max(0, ...lvals.map((v) => v ?? 0)));
  const step = (W - L - R) / Math.max(1, data.length);
  const yb = (v: number) => T + (H - T - B) * (1 - v / bmax);
  const yl = (v: number) => T + (H - T - B) * (1 - v / lmax);
  const pts = lvals.map((v, i) => (v === null ? null : `${L + step * i + step / 2},${yl(v)}`)).filter(Boolean).join(' ');
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={ariaLabel}>
        {ticks(bmax).map((t, i) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={yb(t)} y2={yb(t)} stroke={GRID} strokeDasharray="2 4" />
            <text x={L - 6} y={yb(t) + 4} fontSize="11" textAnchor="end" fill={AXIS}>{fmt(t)}</text>
            <text x={W - R + 6} y={yb(t) + 4} fontSize="11" fill={AXIS}>{fmt((lmax / 4) * i)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const v = Number(d[bar.key]) || 0;
          const cx = L + step * i + step / 2;
          return (
            <g key={i}>
              <rect x={cx - step * 0.3} y={yb(v)} width={step * 0.6} height={H - B - yb(v)} fill={bar.color} stroke="var(--color-tide)">
                <title>{`${String(d[x])}: ${bar.label} ${fmt(v)}${lvals[i] !== null ? `, ${line.label} ${fmt(lvals[i])}` : ''}`}</title>
              </rect>
              {(data.length <= 14 || i % 2 === 0) && <text x={cx} y={H - 6} fontSize="11" textAnchor="middle" fill={AXIS}>{String(d[x])}</text>}
            </g>
          );
        })}
        <polyline points={pts} fill="none" stroke={line.color} strokeWidth="2" />
        {lvals.map((v, i) => (v === null ? null : <circle key={i} cx={L + step * i + step / 2} cy={yl(v)} r="3" fill={line.color} />))}
      </svg>
      <Legend series={[bar, line]} />
    </div>
  );
}

export type ScatterGroup = { key: string; label: string; fill: string; stroke: string; note: string };

/** Scatter plot with colour groups, optional reference lines and a ring for highlighted points. */
export function ScatterPlot({ points, xLabel, yLabel, xDomain, yDomain, height = 250, ariaLabel, groups, xRef, yRef, xRefLabel, yRefLabel }: {
  points: { x: number; y: number; label: string; highlight?: boolean; group?: string }[];
  xLabel: string; yLabel: string; xDomain?: [number, number]; yDomain: [number, number]; height?: number; ariaLabel: string;
  groups?: ScatterGroup[]; xRef?: number; yRef?: number; xRefLabel?: string; yRefLabel?: string;
}) {
  const W = 1000, H = height, L = 40, B = 28, T = 8, R = 12;
  const xmax = xDomain?.[1] ?? niceMax(Math.max(1, ...points.map((p) => p.x)));
  const xmin = xDomain?.[0] ?? 0;
  const sx = (v: number) => L + ((v - xmin) / (xmax - xmin)) * (W - L - R);
  const sy = (v: number) => T + (1 - (v - yDomain[0]) / (yDomain[1] - yDomain[0])) * (H - T - B);
  const xt = ticks(xmax - xmin).map((t) => t + xmin);
  const yt = ticks(yDomain[1] - yDomain[0]).map((t) => t + yDomain[0]);
  const g = new Map((groups ?? []).map((gr) => [gr.key, gr]));
  const sorted = [...points].sort((a, b) => Number(!!a.highlight) - Number(!!b.highlight));
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={ariaLabel}>
        {yt.map((t) => (
          <g key={`y${t}`}>
            <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke={GRID} strokeDasharray="2 4" />
            <text x={L - 8} y={sy(t) + 4} fontSize="13" textAnchor="end" fill={AXIS}>{fmt(t)}</text>
          </g>
        ))}
        {xt.map((t) => (
          <g key={`x${t}`}>
            <line x1={sx(t)} x2={sx(t)} y1={T} y2={H - B} stroke={GRID} strokeDasharray="2 4" />
            <text x={sx(t)} y={H - 8} fontSize="13" textAnchor="middle" fill={AXIS}>${fmt(t)}</text>
          </g>
        ))}
        {xRef !== undefined && (
          <g>
            <line x1={sx(xRef)} x2={sx(xRef)} y1={T} y2={H - B} stroke="var(--color-ink-2)" strokeWidth="1.5" strokeDasharray="6 4" opacity="0.6" />
            {xRefLabel && <text x={sx(xRef) + 6} y={H - B - 8} fontSize="12.5" fill="var(--color-ink-2)">{xRefLabel}</text>}
          </g>
        )}
        {yRef !== undefined && (
          <g>
            <line x1={L} x2={W - R} y1={sy(yRef)} y2={sy(yRef)} stroke="var(--color-ink-2)" strokeWidth="1.5" strokeDasharray="6 4" opacity="0.6" />
            {yRefLabel && <text x={W - R - 4} y={sy(yRef) - 6} fontSize="12.5" textAnchor="end" fill="var(--color-ink-2)">{yRefLabel}</text>}
          </g>
        )}
        <text x={W - R} y={H - B - 26} fontSize="13" textAnchor="end" fill={AXIS}>{xLabel}</text>
        <text x={L + 6} y={T + 14} fontSize="13" fill={AXIS}>{yLabel}</text>
        {sorted.map((p, i) => {
          const gr = p.group ? g.get(p.group) : undefined;
          return (
            <circle key={i} cx={sx(p.x)} cy={sy(Math.max(yDomain[0], p.y))} r={p.highlight ? 7 : 5.5}
              fill={gr?.fill ?? 'var(--color-mist)'} stroke={p.highlight ? 'var(--color-ink)' : gr?.stroke ?? 'var(--color-slate)'}
              strokeWidth={p.highlight ? 2.5 : 1} fillOpacity={0.9}>
              <title>{`${p.label}: $${p.x}, rating ${p.y}${gr ? ` (${gr.label})` : ''}`}</title>
            </circle>
          );
        })}
      </svg>
      {groups && (
        <div className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2 text-sm">
          {groups.map((gr) => (
            <div key={gr.key} className="flex items-start gap-2">
              <span className="mt-1 inline-block w-3 h-3 rounded-full shrink-0" style={{ background: gr.fill, border: `1px solid ${gr.stroke}` }} />
              <span><span className="font-medium">{gr.label}</span> <span className="text-slate">{gr.note}</span></span>
            </div>
          ))}
          <div className="flex items-start gap-2">
            <span className="mt-1 inline-block w-3 h-3 rounded-full shrink-0 border-[2.5px] border-ink bg-paper" />
            <span><span className="font-medium">Ring</span> <span className="text-slate">the property has a price recommendation above</span></span>
          </div>
        </div>
      )}
    </div>
  );
}

/** Donut chart with the total in the middle and a legend with shares. */
export function Donut({ slices, size = 170, centerLabel, ariaLabel }: {
  slices: { label: string; value: number; color: string }[]; size?: number; centerLabel: string; ariaLabel: string;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  const r = 42, c = 2 * Math.PI * r;
  const arcs = slices.reduce<{ sl: (typeof slices)[number]; len: number; off: number }[]>((out, sl) => {
    const prev = out[out.length - 1];
    return [...out, { sl, len: (sl.value / total) * c, off: prev ? prev.off + prev.len : 0 }];
  }, []);
  return (
    <div className="flex flex-col items-center gap-3">
      <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={ariaLabel}>
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--color-fog)" strokeWidth="16" />
        {arcs.map(({ sl, len, off }) => (
          <circle key={sl.label} cx="60" cy="60" r={r} fill="none" stroke={sl.color} strokeWidth="16"
            strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-off} transform="rotate(-90 60 60)">
            <title>{`${sl.label}: ${sl.value} (${Math.round((sl.value / total) * 100)}%)`}</title>
          </circle>
        ))}
        <text x="60" y="58" textAnchor="middle" fontSize="20" fontWeight="700" fill="var(--color-ink)">{total}</text>
        <text x="60" y="74" textAnchor="middle" fontSize="9.5" fill={AXIS}>{centerLabel}</text>
      </svg>
      <ul className="w-full space-y-1.5 text-sm">
        {slices.map((sl) => (
          <li key={sl.label} className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2"><span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: sl.color }} />{sl.label}</span>
            <span className="font-semibold">{Math.round((sl.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
