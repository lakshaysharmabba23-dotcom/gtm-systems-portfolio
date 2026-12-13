import type { AIProvider, SignalType } from "@/lib/types";
import { classifySignalType } from "@/lib/ingestion/normalize";

/** What a given kind of signal usually means for outbound timing, and the
 * honest way to open on it. Same text for every company with that signal
 * type — this is a template, and the UI says so. */
const PLAYBOOK: Record<SignalType, { problem: string; angle: string }> = {
  funding: {
    problem: "New funding usually comes with a mandate to grow pipeline quickly, before the team and tooling to do it exist.",
    angle: "Open with the raise itself, then offer a way to get outbound moving without waiting on new hires.",
  },
  hiring: {
    problem: "Hiring for revenue roles means outbound is being built right now, and the first months are when process and tooling get chosen.",
    angle: "Cite the open roles as the reason you are reaching out, and offer to shorten the ramp for the people they are about to bring on.",
  },
  leadership_change: {
    problem: "A new revenue leader typically re-evaluates the stack and the plan within their first 90 days.",
    angle: "Congratulate them on the role, then offer one specific idea they could use in their first review.",
  },
  product_launch: {
    problem: "A launch brings a burst of new attention that outbound can turn into pipeline, if follow-up is fast.",
    angle: "Reference the launch and offer a concrete way to follow up on the interest it creates.",
  },
  expansion: {
    problem: "Entering a new market means building pipeline from zero where the brand is not yet known.",
    angle: "Lead with the new market and offer targeted local outreach rather than a generic pitch.",
  },
  tech_adoption: {
    problem: "Changing tools is a sign the team is actively rebuilding how it works, and open to what plugs into it.",
    angle: "Name the tooling change and offer something that fits alongside it.",
  },
  news_mention: {
    problem: "Public attention often precedes a push to act on it, but a mention alone is a weaker signal.",
    angle: "Reference the mention lightly and ask a question instead of pitching.",
  },
  other: {
    problem: "There is some public activity here, but not enough to say what the company is trying to do.",
    angle: "Ask a genuine question about the activity instead of assuming a need.",
  },
};

/** Free, offline "AI" provider used by default (AI_PROVIDER=demo or
 * unset). Doesn't call any model — it extracts the evidence bullets that
 * why-now.ts embeds in the prompt and stitches a templated analysis
 * around them, so the output is always grounded in real evidence and
 * always $0. This is what makes DEMO_MODE fully functional with no keys. */
export class DemoAIProvider implements AIProvider {
  name = "demo";

  async complete(input: { system: string; prompt: string }): Promise<{ text: string; cost_usd: number }> {
    const bulletLines = input.prompt
      .split("\n")
      .filter((line) => line.trim().startsWith("- ["))
      .map((line) => line.trim());

    const evidence = bulletLines.map((line) => {
      const match = line.match(/^- \[(.+?)\]\((.+?)\)\s*—\s*(.+)$/);
      return {
        claim: match?.[3] ?? line.replace(/^- /, ""),
        source_name: match?.[1] ?? "source",
        source_url: match?.[2] ?? "",
      };
    });

    const topClaim = (evidence[0]?.claim ?? "Recent public activity").replace(/[.\s]+$/, "");
    const others = Math.max(0, evidence.length - 1);
    const playbook = PLAYBOOK[classifySignalType(topClaim, "")];

    const payload = {
      why_now: `${topClaim}${others > 0 ? `, plus ${others} other recent ${others === 1 ? "signal" : "signals"}` : ""}.`,
      likely_problem: playbook.problem,
      recommended_angle: playbook.angle,
      evidence: evidence.map((e) => ({
        claim: e.claim,
        source_url: e.source_url,
        source_name: e.source_name,
      })),
    };

    return { text: JSON.stringify(payload), cost_usd: 0 };
  }
}
