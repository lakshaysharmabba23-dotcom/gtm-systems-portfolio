import type { AIProvider } from "@/lib/types";
import { chatCompletion } from "@/lib/ai/providers/openai-compatible";

const BASE_URL = "https://openrouter.ai/api/v1";

/** Tries a short list of free OpenRouter models in order, falling through
 * to the next only when one fails — free-tier models are individually
 * flaky (rate limits, truncation, upstream hiccups on a shared pool), so
 * a small fallback chain meaningfully raises the odds of a real AI
 * response before the caller gives up and falls back to demo/heuristic.
 * Live-benchmarked ordering: lfm-2.5-2.6b won 3/3 repeated trials on the
 * real task shape, nemotron-3-ultra and gemma-4-31b were each flakier
 * (slow/rate-limited) but still worth trying before giving up entirely. */
export class OpenRouterProvider implements AIProvider {
  name = "openrouter";
  private apiKey: string;
  private models: string[];

  constructor(opts: { apiKey: string; models: string[] }) {
    this.apiKey = opts.apiKey;
    this.models = opts.models;
  }

  async complete(input: { system: string; prompt: string; max_tokens?: number }): Promise<{
    text: string;
    cost_usd: number;
  }> {
    let lastError: unknown;
    for (const model of this.models) {
      try {
        return await chatCompletion({
          label: "openrouter",
          baseUrl: BASE_URL,
          apiKey: this.apiKey,
          model,
          system: input.system,
          prompt: input.prompt,
          max_tokens: input.max_tokens,
        });
      } catch (err) {
        lastError = err;
        console.warn(`[openrouter] ${model} failed, trying next in chain: ${(err as Error).message}`);
      }
    }
    throw new Error(`openrouter: all ${this.models.length} models in the fallback chain failed — ${(lastError as Error).message}`);
  }
}
