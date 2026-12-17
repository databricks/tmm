import { useId, useState } from 'react'

type Point = {
  label: string
  value: number
  /** Optional tooltip text for this point (defaults to "label: value") */
  tip?: string
}

type Props = {
  points: Point[]
  /** indexes to label above the ridge */
  labelled?: number[]
  selected?: number
  onSelect?: (i: number) => void
  height?: number
  tone?: 'tide' | 'glow'
  /** 'alpenglow': the fill colour encodes absolute height, so the shore stays cool and the summits glow warm */
  scale?: 'default' | 'alpenglow'
  /** Optional dashed reference line at this value (same units as the points) */
  threshold?: number
  thresholdLabel?: string
  /** One small focusable tick per point along the shoreline; hover or focus shows the point's tip */
  ticks?: boolean
  ariaLabel: string
}

/** Alpenglow ramp, from the shoreline (offset 0) up to the top of the plot (offset 1). */
export const ALPENGLOW_STOPS = [
  { offset: 0, color: '#0f2e36', opacity: 0.92 }, // ink: the base stays cool
  { offset: 0.36, color: '#1f7a72', opacity: 0.9 }, // tide
  { offset: 0.6, color: '#e0a43a', opacity: 0.88 }, // amber
  { offset: 0.8, color: '#c94f6d', opacity: 0.9 }, // alpenglow rose
  { offset: 1, color: '#ff8a65', opacity: 0.95 }, // highlight at the summit
] as const

const HIGHLIGHT = '#ff8a65'
/** Alpenglow rose, darkened so warm labels pass 4.5:1 on white */
const WARM_TEXT = '#a83a57'
/** y of the highest point in the plot (value = max) */
const TOP = 52

/**
 * Monotone cubic (Fritsch–Carlson) through points: the curve never overshoots
 * between neighbours, so it cannot dip below a low point or rise above a peak.
 */
function monotonePath(xs: number[], ys: number[]): string {
  const n = xs.length
  if (n === 1) return `M ${xs[0]} ${ys[0]}`
  const d: number[] = []
  for (let k = 0; k < n - 1; k++) d.push((ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k]))
  const m: number[] = new Array<number>(n)
  m[0] = d[0]
  m[n - 1] = d[n - 2]
  for (let k = 1; k < n - 1; k++) m[k] = d[k - 1] * d[k] <= 0 ? 0 : (d[k - 1] + d[k]) / 2
  for (let k = 0; k < n - 1; k++) {
    if (d[k] === 0) {
      m[k] = 0
      m[k + 1] = 0
      continue
    }
    const a = m[k] / d[k]
    const b = m[k + 1] / d[k]
    const s = a * a + b * b
    if (s > 9) {
      const t = 3 / Math.sqrt(s)
      m[k] = t * a * d[k]
      m[k + 1] = t * b * d[k]
    }
  }
  let path = `M ${xs[0]} ${ys[0]}`
  for (let k = 0; k < n - 1; k++) {
    const h = xs[k + 1] - xs[k]
    const c1x = xs[k] + h / 3
    const c1y = ys[k] + (m[k] * h) / 3
    const c2x = xs[k + 1] - h / 3
    const c2y = ys[k + 1] - (m[k + 1] * h) / 3
    path += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${xs[k + 1]} ${ys[k + 1]}`
  }
  return path
}

/**
 * The Ridge & Shore signature: data drawn as a mountain silhouette that falls
 * to a shoreline. Each peak is one data point; the shore is the baseline.
 */
export function RidgeLine({
  points,
  labelled = [],
  selected,
  onSelect,
  height = 150,
  tone = 'tide',
  scale = 'default',
  threshold,
  thresholdLabel,
  ticks = false,
  ariaLabel,
}: Props) {
  const uid = useId().replace(/:/g, '')
  const [active, setActive] = useState<number | null>(null)
  const W = 1000
  const H = height
  const shore = H - 18
  const max = Math.max(...points.map((p) => p.value))
  const min = Math.min(...points.map((p) => p.value))
  const floor = min * 0.55
  const step = W / (points.length - 1)
  const alpenglow = scale === 'alpenglow'
  const interactive = Boolean(onSelect || ticks)

  // Clamped to the plot so no point, and so no part of the curve, leaves the shore-to-top band
  const toY = (v: number) => Math.min(shore, Math.max(TOP, shore - ((v - floor) / (max - floor)) * (shore - TOP)))
  const xs = points.map((_, i) => i * step)
  const coords = points.map((p, i) => [xs[i], toY(p.value)] as const)
  const ridge = monotonePath(xs, coords.map((c) => c[1]))
  const thresholdY = threshold === undefined ? undefined : toY(threshold)

  const fill = tone === 'tide' ? 'var(--color-ink-2)' : 'var(--color-glow)'
  const fillRef = alpenglow ? `url(#${uid}-alpenglow)` : `url(#ridge-${tone})`
  const wave = Array.from({ length: 41 }, (_, i) => `${i * 25},${shore + 7 + (i % 2 ? 2.5 : -2.5)}`).join(' ')

  const tipOf = (i: number) => points[i].tip ?? `${points[i].label}: ${points[i].value}`
  const tooltip =
    active === null
      ? null
      : (() => {
          const text = tipOf(active)
          const bw = Math.round(text.length * 7.4 + 20)
          const bx = Math.min(Math.max(coords[active][0] - bw / 2, 4), W - bw - 4)
          return { text, bx, bw }
        })()

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto block"
      role={interactive ? 'group' : 'img'}
      aria-label={ariaLabel}
    >
      <defs>
        <linearGradient id={`ridge-${tone}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={fill} stopOpacity="0.95" />
          <stop offset="1" stopColor={fill} stopOpacity="0.55" />
        </linearGradient>
        {alpenglow && (
          <>
            {/* userSpaceOnUse: the colour at any point depends on its absolute height */}
            <linearGradient id={`${uid}-alpenglow`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={shore} y2={TOP}>
              {ALPENGLOW_STOPS.map((s) => (
                <stop key={s.offset} offset={s.offset} stopColor={s.color} stopOpacity={s.opacity} />
              ))}
            </linearGradient>
            {/* Glow only fades in across the top band */}
            <linearGradient id={`${uid}-fade`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={TOP} y2={TOP + 44}>
              <stop offset="0" stopColor="#fff" />
              <stop offset="1" stopColor="#000" />
            </linearGradient>
            <mask id={`${uid}-mask`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
              <rect x="0" y="0" width={W} height={H} fill={`url(#${uid}-fade)`} />
            </mask>
            <filter id={`${uid}-blur`} x="-5%" y="-50%" width="110%" height="200%">
              <feGaussianBlur stdDeviation="5" />
            </filter>
          </>
        )}
      </defs>
      <path d={`${ridge} L ${W} ${shore} L 0 ${shore} Z`} fill={fillRef} />
      {alpenglow && (
        <path
          d={ridge}
          fill="none"
          stroke={HIGHLIGHT}
          strokeWidth="8"
          strokeOpacity="0.55"
          strokeLinejoin="round"
          filter={`url(#${uid}-blur)`}
          mask={`url(#${uid}-mask)`}
          className="ridge-draw"
          style={{ ['--len' as string]: 3000 }}
        />
      )}
      <path
        d={ridge}
        fill="none"
        stroke="var(--color-paper)"
        strokeOpacity="0.55"
        strokeWidth="1.5"
        className="ridge-draw"
        style={{ ['--len' as string]: 3000 }}
      />
      <line x1="0" x2={W} y1={shore} y2={shore} stroke="var(--color-tide)" strokeWidth="2" />
      <polyline points={wave} fill="none" stroke="var(--color-tide)" strokeOpacity="0.45" strokeWidth="1.2" />

      {thresholdY !== undefined && (
        <g>
          <line
            x1="0"
            x2={W}
            y1={thresholdY}
            y2={thresholdY}
            stroke={WARM_TEXT}
            strokeOpacity="0.6"
            strokeWidth="1"
            strokeDasharray="5 6"
          />
          {thresholdLabel && (() => {
            // Two short lines at the left: the points above the line are on the right, so this stays clear of them
            const [first, ...rest] = thresholdLabel.split(': ')
            const second = rest.join(': ')
            return (
              <text
                x={6}
                y={thresholdY - (second ? 22 : 8)}
                textAnchor="start"
                fontSize="13"
                fill={WARM_TEXT}
                stroke="#fff"
                strokeWidth="4"
                strokeLinejoin="round"
                paintOrder="stroke"
              >
                <tspan x={6}>{second ? `${first}:` : first}</tspan>
                {second && <tspan x={6} dy="15">{second}</tspan>}
              </text>
            )
          })()}
        </g>
      )}

      {coords.map(([x, y], i) => {
        const isSel = i === selected
        const isActive = active === i
        const show = isSel || labelled.includes(i)
        const hot = threshold !== undefined && points[i].value > threshold
        return (
          <g key={i}>
            {interactive && (
              <rect
                x={x - step / 2}
                y={0}
                width={step}
                height={shore}
                fill="transparent"
                className={onSelect ? 'cursor-pointer' : undefined}
                role={onSelect ? 'button' : 'img'}
                aria-label={tipOf(i)}
                tabIndex={0}
                onClick={onSelect ? () => onSelect(i) : undefined}
                onKeyDown={
                  onSelect
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onSelect(i)
                        }
                      }
                    : undefined
                }
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              />
            )}
            {ticks && (
              <circle
                cx={x}
                cy={shore}
                r={isActive ? 3.5 : 2.2}
                fill="var(--color-paper)"
                stroke="var(--color-tide)"
                strokeWidth="1.2"
                pointerEvents="none"
              />
            )}
            {isActive && !show && (
              <circle cx={x} cy={y} r={4} fill="var(--color-paper)" stroke="var(--color-ink)" pointerEvents="none" />
            )}
            {show && (
              <>
                <line x1={x} x2={x} y1={y - 4} y2={y - 16} stroke="var(--color-ink)" strokeWidth="1" />
                <circle cx={x} cy={y} r={isSel ? 5 : 3} fill={isSel ? 'var(--color-lichen)' : 'var(--color-paper)'} stroke="var(--color-ink)" />
                <text
                  x={Math.min(Math.max(x, 60), W - 60)}
                  y={y - 22}
                  textAnchor="middle"
                  fontSize="15"
                  fontWeight={isSel ? 650 : 500}
                  fill={hot ? WARM_TEXT : 'var(--color-ink)'}
                >
                  {points[i].label}
                </text>
              </>
            )}
          </g>
        )
      })}

      {tooltip && (
        <g pointerEvents="none">
          <rect x={tooltip.bx} y={6} width={tooltip.bw} height={26} rx={5} fill="var(--color-ink)" />
          <text x={tooltip.bx + tooltip.bw / 2} y={24} textAnchor="middle" fontSize="14" fill="var(--color-paper)">
            {tooltip.text}
          </text>
        </g>
      )}
    </svg>
  )
}

/** Horizontal key for the alpenglow scale. Text carries the meaning; the bar is decorative. */
export function AlpenglowLegend({ low = 'lower demand', high = 'highest demand' }: { low?: string; high?: string }) {
  const background = `linear-gradient(to right, ${ALPENGLOW_STOPS.map((s) => `${s.color} ${s.offset * 100}%`).join(', ')})`
  return (
    <div className="flex items-center gap-2 text-xs text-slate whitespace-nowrap">
      <span>{low}</span>
      <span aria-hidden="true" className="block h-2.5 rounded-full" style={{ width: 120, background }} />
      <span>{high}</span>
    </div>
  )
}
