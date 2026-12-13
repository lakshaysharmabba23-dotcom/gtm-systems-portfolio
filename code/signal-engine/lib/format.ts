import type { SignalType } from "@/lib/types";

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return "—";
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return months < 12 ? `${months}mo ago` : `${Math.floor(months / 12)}y ago`;
}

export const SIGNAL_LABEL: Record<SignalType, string> = {
  funding: "Funding",
  hiring: "Hiring",
  leadership_change: "Leadership",
  product_launch: "Launch",
  expansion: "Expansion",
  news_mention: "In the news",
  tech_adoption: "Tech",
  other: "Other",
};

/** Muted hues, one per signal type — used only for a small dot. */
export const SIGNAL_HUE: Record<SignalType, number> = {
  funding: 152,
  hiring: 215,
  leadership_change: 275,
  product_launch: 28,
  expansion: 335,
  news_mention: 45,
  tech_adoption: 190,
  other: 90,
};

export const FACTOR_LABEL: Record<string, string> = {
  industry: "Industry",
  employee: "Company size",
  geography: "Location",
  funding: "Funding",
  technology: "Tech stack",
  signal_strength: "Signal strength",
  signal_recency: "Recency",
};

export function formatUsd(n: number | null | undefined): string | null {
  if (n === null || n === undefined) return null;
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${n}`;
}
