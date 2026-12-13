"use client";

import { withBase } from "@/lib/base-path";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/Spinner";

export function QuickIngestBar() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error" | "info"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const companies = input.split(/[;\n]+|,(?![^(]*\))/).map((s) => s.trim()).filter(Boolean);
    if (companies.length === 0 || loading) return;

    setLoading(true);
    setMessage({ tone: "info", text: `Checking public sources for ${companies.length === 1 ? companies[0] : `${companies.length} companies`}…` });
    try {
      const res = await fetch(withBase("/api/pipeline"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetCompanies: companies, maxCompanies: 10 }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "The search didn't finish.");

      const none: string[] = data.result?.noSignalCompanies ?? [];
      const found = companies.length - none.length;
      if (found === 0) {
        setMessage({ tone: "error", text: `Nothing public found for ${none.join(", ")} right now. Nothing was added.` });
      } else {
        setMessage({
          tone: "ok",
          text:
            none.length === 0
              ? `Found real signals for ${found} ${found === 1 ? "company" : "companies"} and scored them.`
              : `Found signals for ${found} of ${companies.length}. Nothing public turned up for ${none.join(", ")}.`,
        });
        setInput("");
        router.refresh();
      }
    } catch (err) {
      setMessage({ tone: "error", text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="card p-5">
      <label htmlFor="company-search" className="font-display text-xl">
        Look up a company
      </label>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Searches news, job boards, forums, certificates, GitHub and the company&apos;s own site, then scores what it finds. If the name is
        common, add the website: <span className="font-mono text-[13px] text-ink">Linear (linear.app)</span>.
      </p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input
          id="company-search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Company name, or several separated by semicolons"
          disabled={loading}
          className="input"
          autoComplete="off"
        />
        <button type="submit" disabled={loading || !input.trim()} className="btn-primary sm:w-36">
          {loading && <Spinner />}
          {loading ? "Searching…" : "Search"}
        </button>
      </div>
      <p
        role="status"
        aria-live="polite"
        className={`text-sm ${message ? "mt-3" : ""} ${message?.tone === "error" ? "text-danger" : message?.tone === "ok" ? "text-accent" : "text-muted"}`}
      >
        {message?.text}
      </p>
    </form>
  );
}
