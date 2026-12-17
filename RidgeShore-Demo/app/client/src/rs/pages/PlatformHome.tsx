import { useEffect, useMemo, useRef, useState } from 'react';
import { useAnalyticsQuery } from '@databricks/appkit-ui/react';
import { Check, ExternalLink } from 'lucide-react';
import { Button, PageHeader, Panel, Pill, Source } from '../components/ui';
import { QueryState, fmtNum } from '../components/state';
import { RoomSensorsPanel } from '../components/RoomSensorsPanel';

const POLL_MS = 5_000;
const ACTIVE = new Set(['PENDING', 'QUEUED', 'RUNNING', 'TERMINATING', 'BLOCKED', 'WAITING_FOR_RETRY']);

type RunPayload = {
  run_id?: number | string;
  state?: { life_cycle_state?: string; result_state?: string | null; state_message?: string | null };
  run_page_url?: string;
};
type Run = { runId: string; life: string; result: string | null; message: string | null; url: string | null };

const toRun = (runId: string, r: RunPayload): Run => ({
  runId,
  life: r.state?.life_cycle_state ?? 'PENDING',
  result: r.state?.result_state ?? null,
  message: r.state?.state_message ?? null,
  url: r.run_page_url ?? null,
});

const label = (r: Run) => {
  if (ACTIVE.has(r.life)) return r.life === 'RUNNING' || r.life === 'TERMINATING' ? 'Running' : 'Pending';
  return r.result === 'SUCCESS' ? 'Succeeded' : `Ended: ${(r.result ?? r.life).toLowerCase().replace(/_/g, ' ')}`;
};

/** Starts one run of the foundation job (jobs plugin, as the app's service principal) and follows it. */
function FoundationJobPanel({ onFinished }: { onFinished: () => void }) {
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const guard = useRef(false);
  const active = !!run && ACTIVE.has(run.life);

  useEffect(() => {
    if (!run || !active) return;
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/jobs/default/runs/${run.runId}`);
        if (!res.ok) return;
        const next = toRun(run.runId, (await res.json()) as RunPayload);
        setRun(next);
        if (!ACTIVE.has(next.life)) onFinished();
      } catch {
        // a failed poll is not a failed run
      }
    }, POLL_MS);
    return () => clearTimeout(t);
  }, [run, active, onFinished]);

  const start = async () => {
    if (guard.current || active) return;
    guard.current = true;
    setStarting(true);
    setError(null);
    try {
      const res = await fetch('/api/jobs/default/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as { runId?: number | string; error?: string };
      if (!res.ok || data.runId === undefined) throw new Error(String(data.error ?? 'The run did not start.'));
      setRun({ runId: String(data.runId), life: 'PENDING', result: null, message: null, url: null });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The run did not start.');
    } finally {
      guard.current = false;
      setStarting(false);
    }
  };

  return (
    <Panel title="Foundation job" action={<Pill tone="slate">ridge_shore_foundation_refresh</Pill>}>
      <p className="text-sm text-slate mb-3 max-w-[70ch]">
        Seven tasks: replay the next slice of the booking feed, refresh the pipeline, check the quarantine, log a data-quality
        incident above the threshold, check the pricing data product and run a final check. One click starts one run.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={() => void start()} variant="primary">
          {starting ? 'Starting…' : active ? 'Run in progress' : 'Run the foundation job'}
        </Button>
        {run && (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium">
            {active ? <span className="h-2 w-2 rounded-full bg-tide animate-pulse" aria-hidden="true" /> : run.result === 'SUCCESS' ? <Check size={16} className="text-tide" /> : null}
            {`Run ${run.runId}: ${label(run)}`}
          </span>
        )}
        {run?.url && (
          <a href={run.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-ink-2 hover:underline">
            Open in Jobs <ExternalLink size={14} aria-hidden="true" />
          </a>
        )}
      </div>
      {error && <p className="mt-3 text-sm text-glow">{error}</p>}
      {run?.result && run.result !== 'SUCCESS' && <p className="mt-3 text-sm text-glow">{run.message ?? `The run ended: ${run.result.toLowerCase()}.`}</p>}
    </Panel>
  );
}

function DataPanels() {
  const none = useMemo(() => ({}), []);
  const counts = useAnalyticsQuery('platform_data_counts', none);
  const batches = useAnalyticsQuery('platform_replay_cursor', none);
  const incidents = useAnalyticsQuery('platform_dq_incidents', none);

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-2">
      <Panel title="What the job produced">
        <QueryState loading={counts.loading} error={counts.error} data={counts.data}>
          {(rows) => (
            <table className="w-full text-sm">
              <tbody>
                {rows.map((r) => (
                  <tr key={String(r.asset)} className="border-t border-line first:border-t-0">
                    <td className="py-2 font-mono text-[13px]">{r.asset}</td>
                    <td className="py-2 text-right">{fmtNum(r.row_count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </QueryState>
        <div className="mt-3"><Source>hospitality_core (reload the page after a run)</Source></div>
      </Panel>

      <Panel title="Replayed batches">
        <QueryState loading={batches.loading} error={batches.error} data={batches.data} empty="No batch replayed yet. Run the foundation job.">
          {(rows) => (
            <table className="w-full text-sm">
              <thead className="text-left text-slate"><tr><th className="font-medium pb-2">Replayed at</th><th className="font-medium pb-2 text-right">Events</th><th className="font-medium pb-2 text-right">Defects</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={String(r.batch_id)} className="border-t border-line">
                    <td className="py-2">{String(r.replayed_at).slice(0, 19).replace('T', ' ')} UTC</td>
                    <td className="py-2 text-right">{fmtNum(r.events)}</td>
                    <td className="py-2 text-right">{fmtNum(r.defects)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </QueryState>
        <div className="mt-3"><Source>hospitality_meta.replay_cursor</Source></div>
      </Panel>

      <Panel className="lg:col-span-2" title="Data-quality incidents">
        <QueryState loading={incidents.loading} error={incidents.error} data={incidents.data} empty="No incident: every batch so far stayed under the quarantine threshold.">
          {(rows) => (
            <table className="w-full text-sm">
              <thead className="text-left text-slate"><tr><th className="font-medium pb-2">Detected</th><th className="font-medium pb-2">Source</th><th className="font-medium pb-2 text-right">Quarantined</th><th className="font-medium pb-2 text-right">Threshold</th><th className="font-medium pb-2">Failed rules</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={String(r.batch_id)} className="border-t border-line">
                    <td className="py-2">{String(r.detected_at).slice(0, 19).replace('T', ' ')}</td>
                    <td className="py-2 font-mono text-[13px]">{r.source_table}</td>
                    <td className="py-2 text-right">{fmtNum(r.quarantined_rows)}</td>
                    <td className="py-2 text-right">{fmtNum(r.threshold)}</td>
                    <td className="py-2 text-slate">{typeof r.failed_rules === 'string' ? r.failed_rules : JSON.stringify(r.failed_rules)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </QueryState>
        <div className="mt-3"><Source>hospitality_meta.dq_incidents (written by the log_dq_incident task)</Source></div>
      </Panel>
    </div>
  );
}

/** Real-time events: the live Zerobus stream, plus the job that builds the data. */
export function PlatformHome() {
  const [refreshKey, setRefreshKey] = useState(0);
  return (
    <>
      <PageHeader
        title="Real-time events"
        subtitle="Smart-lock and room-sensor events stream into a Delta table through Zerobus Ingest. The foundation job turns booking changes into governed tables."
      />
      <div className="mb-5"><RoomSensorsPanel /></div>
      <FoundationJobPanel onFinished={() => setRefreshKey((k) => k + 1)} />
      <DataPanels key={refreshKey} />
    </>
  );
}
