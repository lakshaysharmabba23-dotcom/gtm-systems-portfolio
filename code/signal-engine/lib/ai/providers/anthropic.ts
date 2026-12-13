import type { AIProvider } from "@/lib/types";

interface MessagesResponse {
  content: Array<{ type: string; text?: string }>;
  usage?: { input_tokens: number; output_tokens: number };
}

// $ per 1K tokens (input, output).
const PRICING: Record<string, { in: number; out: number }> = {
  "claude-haiku-4-5-20251001": { in: 0.001, out: 0.005 },
  "claude-sonnet-5": { in: 0.003, out: 0.015 },
};

/** Optional, pay-as-you-go on the user's own key. Never the default
 * provider — only used when AI_PROVIDER=anthropic is set explicitly. */
export class AnthropicProvider implements AIProvider {
  name = "anthropic";
  private apiKey: string;
  private model: string;

  constructor(opts: { apiKey: string; model: string }) {
    this.apiKey = opts.apiKey;
    this.model = opts.model;
  }

  async complete(input: { system: string; prompt: string; max_tokens?: number }): Promise<{
    text: string;
    cost_usd: number;
  }> {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        system: input.system,
        max_tokens: input.max_tokens ?? 500,
        messages: [{ role: "user", content: input.prompt }],
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      throw new Error(`anthropic completion failed: HTTP ${res.status} — ${await res.text()}`);
    }
    const json = (await res.json()) as MessagesResponse;
    const text = json.content.find((c) => c.type === "text")?.text ?? "";
    const price = PRICING[this.model];
    const cost_usd = json.usage && price
      ? (json.usage.input_tokens / 1000) * price.in + (json.usage.output_tokens / 1000) * price.out
      : 0;
    return { text, cost_usd };
  }
}
