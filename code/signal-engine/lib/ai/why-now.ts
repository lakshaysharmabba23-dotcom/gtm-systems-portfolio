import { z } from "zod";
import type { Company, Evidence, ScoreResult, WhyNowResult } from "@/lib/types";
import { getAIProvider } from "@/lib/ai/index";
import { DemoAIProvider } from "@/lib/ai/providers/demo";
import { withRetry } from "@/lib/jobs/retry";

const WhyNowSchema = z.object({
  why_now: z.string().min(1),
  likely_problem: z.string().min(1),
  recommended_angle: z.string().min(1),
  evidence: z.array(
    z.object({
      claim: z.string().min(1),
      source_url: z.string(),
      source_name: z.string(),
    })
  ),
});

const SYSTEM_PROMPT =
  "You are a GTM research analyst. You are given a company, its ICP score, and a list of " +
  "evidence items with real source URLs. Write a brief why-now analysis grounded ONLY in the " +
  "evidence provided — never invent facts, dates, or figures that aren't in the evidence. " +
  "Keep why_now, likely_problem, and recommended_angle to ONE short sentence each — brevity " +
  "matters more than detail, and a truncated response is useless. " +
  'Respond with ONLY a JSON object: {"why_now": string, "likely_problem": string, ' +
  '"recommended_angle": string, "evidence": [{"claim": string, "source_url": string, ' +
  '"source_name": string}]}. Every evidence.source_url in your response must be copied ' +
  "verbatim from the input evidence list — do not fabricate a URL.";

export interface WhyNowEvidenceInput {
  claim: string;
  source_url: string;
  source_name: string;
}

function buildPrompt(company: Company, score: ScoreResult, evidence: WhyNowEvidenceInput[]): string {
  const evidenceLines = evidence
    .map((e) => `- [${e.source_name}](${e.source_url}) — ${e.claim}`)
    .join("\n");
  return [
    `Company: ${company.name}`,
    `Industry: ${company.industry ?? "unknown"}`,
    `Employees: ${company.employee_count ?? "unknown"}`,
    `ICP total score: ${score.total_score}/100 (qualified: ${score.qualified})`,
    "",
    "Evidence:",
    evidenceLines,
  ].join("\n");
}

/** Drops any evidence item whose source_url wasn't in the input set —
 * the hard guarantee against fabricated citations. If everything gets
 * dropped, the AI output is untrustworthy and we discard it entirely. */
function filterToRealEvidence(candidates: Evidence[], allowedUrls: Set<string>): Evidence[] {
  return candidates.filter((e) => allowedUrls.has(e.source_url));
}

/** Deterministic qualification (scoreCompany) must run before this is ever
 * called — the AI only explains an already-qualified account, it never
 * decides qualification itself. */
export async function generateWhyNow(
  company: Company,
  score: ScoreResult,
  evidence: WhyNowEvidenceInput[]
): Promise<WhyNowResult> {
  if (evidence.length === 0) {
    throw new Error(`Cannot generate why-now for ${company.name}: no evidence available`);
  }

  const provider = getAIProvider();
  const allowedUrls = new Set(evidence.map((e) => e.source_url));
  const prompt = buildPrompt(company, score, evidence);

  try {
    // Retries the full call-and-validate sequence — a free-tier model
    // occasionally returns malformed JSON or fabricates a source_url,
    // and either is worth a second attempt before giving up on real AI.
    const { why_now, likely_problem, recommended_angle, evidence: groundedEvidence, cost_usd } = await withRetry(
      async () => {
        const { text, cost_usd } = await provider.complete({ system: SYSTEM_PROMPT, prompt, max_tokens: 900 });
        const parsed = WhyNowSchema.parse(JSON.parse(text));
        const grounded = filterToRealEvidence(parsed.evidence, allowedUrls);
        if (grounded.length === 0) {
          throw new Error("AI response cited no verifiable evidence — discarding");
        }
        return { ...parsed, evidence: grounded, cost_usd };
      },
      { label: `why-now:${company.name}`, retries: 1 }
    );

    return {
      why_now,
      likely_problem,
      recommended_angle,
      evidence: groundedEvidence,
      provider: provider.name,
      cost_usd,
    };
  } catch (err) {
    if (provider.name === "demo") throw err; // demo provider failing means a real bug
    console.warn(
      `[why-now] ${provider.name} failed or fabricated evidence for ${company.name}, falling back to demo: ${(err as Error).message}`
    );
    return generateWhyNowDemo(company, score, evidence);
  }
}

/** Exposed for tests: run strictly through the free demo provider. */
export async function generateWhyNowDemo(
  company: Company,
  score: ScoreResult,
  evidence: WhyNowEvidenceInput[]
): Promise<WhyNowResult> {
  const provider = new DemoAIProvider();
  const allowedUrls = new Set(evidence.map((e) => e.source_url));
  const prompt = buildPrompt(company, score, evidence);
  const { text, cost_usd } = await provider.complete({ system: SYSTEM_PROMPT, prompt });
  const parsed = WhyNowSchema.parse(JSON.parse(text));
  return {
    ...parsed,
    evidence: filterToRealEvidence(parsed.evidence, allowedUrls),
    provider: provider.name,
    cost_usd,
  };
}
