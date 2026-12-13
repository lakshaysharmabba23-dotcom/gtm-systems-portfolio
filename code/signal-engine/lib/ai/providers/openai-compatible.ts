import type { AIProvider } from "@/lib/types";

interface ChatCompletionResponse {
  choices?: Array<{ message: { content: string } }>;
  usage?: { prompt_tokens: number; completion_tokens: number };
  error?: { message: string };
}

/** $ per 1K tokens (input, output). Unknown models default to $0 tracked
 * cost rather than guessing — the UI labels this "unknown" in that case. */
const PRICING: Record<string, { in: number; out: number }> = {
  "gpt-4o-mini": { in: 0.00015, out: 0.0006 },
  "gpt-4o": { in: 0.0025, out: 0.01 },
};

function estimateCost(model: string, usage?: { prompt_tokens: number; completion_tokens: number }): number {
  if (!usage) return 0;
  if (model.endsWith(":free")) return 0;
  const price = PRICING[model];
  if (!price) return 0;
  return (usage.prompt_tokens / 1000) * price.in + (usage.completion_tokens / 1000) * price.out;
}

/** Raw call to any OpenAI-compatible chat completions endpoint — shared by
 * OpenAICompatibleProvider (single model, e.g. plain OpenAI) and
 * OpenRouterProvider (tries several models in sequence). */
export async function chatCompletion(opts: {
  label: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  system: string;
  prompt: string;
  max_tokens?: number;
}): Promise<{ text: string; cost_usd: number }> {
  const res = await fetch(`${opts.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${opts.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: opts.model,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.prompt },
      ],
      max_tokens: opts.max_tokens ?? 500,
      response_format: { type: "json_object" },
    }),
    // Large/reasoning models on a free tier can genuinely take a while —
    // 60s gives real prompts room without hanging forever on a dead call.
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    throw new Error(`${opts.label} (${opts.model}) failed: HTTP ${res.status} — ${await res.text()}`);
  }
  const json = (await res.json()) as ChatCompletionResponse;
  if (json.error) {
    throw new Error(`${opts.label} (${opts.model}) failed: ${json.error.message}`);
  }
  const text = json.choices?.[0]?.message.content;
  if (!text) {
    throw new Error(`${opts.label} (${opts.model}) returned no content: ${JSON.stringify(json).slice(0, 300)}`);
  }
  return { text, cost_usd: estimateCost(opts.model, json.usage) };
}

/** One implementation for any single-model OpenAI-compatible API — used
 * for plain OpenAI. OpenRouter uses OpenRouterProvider instead, since it
 * proxies many models and benefits from a fallback chain. */
export class OpenAICompatibleProvider implements AIProvider {
  name: string;
  private baseUrl: string;
  private apiKey: string;
  private model: string;

  constructor(opts: { name: string; baseUrl: string; apiKey: string; model: string }) {
    this.name = opts.name;
    this.baseUrl = opts.baseUrl;
    this.apiKey = opts.apiKey;
    this.model = opts.model;
  }

  async complete(input: { system: string; prompt: string; max_tokens?: number }): Promise<{
    text: string;
    cost_usd: number;
  }> {
    return chatCompletion({
      label: this.name,
      baseUrl: this.baseUrl,
      apiKey: this.apiKey,
      model: this.model,
      system: input.system,
      prompt: input.prompt,
      max_tokens: input.max_tokens,
    });
  }
}
