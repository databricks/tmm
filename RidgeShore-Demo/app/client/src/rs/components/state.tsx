import type { ReactNode } from 'react';

export function Loading({ h = 'h-24', label = 'Loading' }: { h?: string; label?: string }) {
  return (
    <div className={`${h} w-full rounded-md bg-fog animate-pulse`} role="status" aria-label={label} />
  );
}

export function ErrorNote({ error }: { error: string | null | undefined }) {
  if (!error) return null;
  return <p className="text-sm text-glow">Could not load this panel: {error}</p>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-slate">{children}</p>;
}

/** Render loading / error / empty / data in one place. */
export function QueryState<T>({ loading, error, data, h, empty, children }: {
  loading: boolean; error: string | null | undefined; data: T[] | null | undefined; h?: string; empty?: ReactNode; children: (rows: T[]) => ReactNode;
}) {
  if (loading && !data) return <Loading h={h} />;
  if (error) return <ErrorNote error={error} />;
  if (!data || data.length === 0) return <Empty>{empty ?? 'No data for this selection.'}</Empty>;
  return <>{children(data)}</>;
}

export const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
export const fmtMoney = (v: unknown, digits = 0) => {
  const n = num(v);
  if (n === null || Number.isNaN(n)) return '—';
  return n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : n >= 10_000 ? `$${(n / 1000).toFixed(1)}K` : `$${n.toLocaleString('en-US', { maximumFractionDigits: digits })}`;
};
export const fmtNum = (v: unknown, digits = 0) => {
  const n = num(v);
  return n === null || Number.isNaN(n) ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: digits });
};
export const pctChange = (cur: unknown, prev: unknown) => {
  const c = num(cur), p = num(prev);
  return c === null || p === null || p === 0 ? undefined : ((c - p) / Math.abs(p)) * 100;
};
