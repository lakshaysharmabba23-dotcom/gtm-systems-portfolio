"use client";

import { withBase } from "@/lib/base-path";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/Spinner";

export function RunPipelineButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function run() {
    if (loading) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(withBase("/api/pipeline"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxCompanies: 25 }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "The scan didn't finish.");
      const { companies_touched = 0, qualified = 0, stoppedEarly = false } = data.result ?? {};
      setFeedback({
        tone: "ok",
        text: `Scanned ${companies_touched} companies — ${qualified} qualified.${stoppedEarly ? " Hit the time limit; the next scan carries on from here." : ""}`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({ tone: "error", text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span role="status" aria-live="polite" className={`text-sm ${feedback?.tone === "error" ? "text-danger" : "text-muted"}`}>
        {feedback?.text}
      </span>
      <button onClick={run} disabled={loading} className="btn-primary">
        {loading && <Spinner />}
        {loading ? "Scanning…" : "Run a scan"}
      </button>
    </div>
  );
}
