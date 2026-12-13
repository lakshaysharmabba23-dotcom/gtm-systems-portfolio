import { getJobRuns } from "@/lib/data-access";
import { RunPipelineButton } from "@/components/RunPipelineButton";
import { EmptyState, PageHeader } from "@/components/ui";
import { timeAgo } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Runs" };

const STATUS: Record<string, { label: string; dot: string }> = {
  success: { label: "Finished", dot: "bg-accent" },
  partial_failure: { label: "Finished with errors", dot: "bg-warn" },
  failed: { label: "Failed", dot: "bg-danger" },
  running: { label: "Running", dot: "bg-faint animate-pulse" },
};

function duration(start: string, end: string | null): string {
  if (!end) return "in progress";
  const s = (new Date(end).getTime() - new Date(start).getTime()) / 1000;
  return s < 90 ? `${s.toFixed(1)}s` : `${Math.round(s / 60)} min`;
}

export default async function AdminPage() {
  const runs = await getJobRuns();

  return (
    <div className="flex flex-col gap-10">
      <PageHeader title="Runs" actions={<RunPipelineButton />}>
        Each scan pulls fresh signals, re-checks companies already tracked for changes, and re-scores everything. Errors are kept per company, so one bad
        source never stops the rest.
      </PageHeader>

      {runs.length === 0 ? (
        <EmptyState title="No runs yet">Press “Run a scan” to start the first one.</EmptyState>
      ) : (
        <ul className="card divide-y divide-line">
          {runs.map((run) => {
            const status = STATUS[run.status] ?? STATUS.running!;
            return (
              <li key={run.run_id} className="p-5">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                  <span className="flex items-center gap-2 font-medium">
                    <span className={`h-2 w-2 rounded-full ${status.dot}`} />
                    {status.label}
                  </span>
                  <span className="text-sm text-muted" title={new Date(run.started_at).toLocaleString()}>
                    {timeAgo(run.started_at)} · {duration(run.started_at, run.finished_at)}
                  </span>
                  <span className="tnum ml-auto font-mono text-sm text-muted">
                    {run.records_processed} signals · {run.records_created} new companies · {run.records_skipped} skipped
                  </span>
                </div>
                {run.errors.length > 0 && (
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer text-muted transition hover:text-ink">
                      {run.errors.length} {run.errors.length === 1 ? "error" : "errors"}
                    </summary>
                    <ul className="mt-2 space-y-1.5 text-faint">
                      {run.errors.map((e, i) => (
                        <li key={i}>
                          {e.context && <span className="text-muted">{e.context}: </span>}
                          {e.message}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
