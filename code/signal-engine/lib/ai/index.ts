import type { AIProvider } from "@/lib/types";
import { DemoAIProvider } from "@/lib/ai/providers/demo";
import { OpenAICompatibleProvider } from "@/lib/ai/providers/openai-compatible";
import { OpenRouterProvider } from "@/lib/ai/providers/openrouter";
import { AnthropicProvider } from "@/lib/ai/providers/anthropic";
import { ClaudeCodeCliProvider } from "@/lib/ai/providers/claude-code-cli";

// Live-benchmarked ordering (see lib/ai/providers/openrouter.ts) — most
// reliable first. AI_MODEL, if set, is promoted to the front of this
// chain rather than replacing it, so a manual override still gets the
// other two as fallback instead of an all-or-nothing single model.
const OPENROUTER_FALLBACK_CHAIN = [
  "liquid/lfm-2.5-2.6b:free",
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "google/gemma-4-31b-it:free",
];

/** Picks the AI provider from env. Defaults to "demo" ($0, no key) —
 * business logic (why-now.ts) never imports a specific provider. */
export function getAIProvider(): AIProvider {
  const providerName = process.env.AI_PROVIDER || "demo";
  const model = process.env.AI_MODEL || "meta-llama/llama-3.1-8b-instruct:free";

  switch (providerName) {
    case "openrouter": {
      const apiKey = process.env.OPENROUTER_API_KEY;
      if (!apiKey) {
        console.warn("[ai] AI_PROVIDER=openrouter but OPENROUTER_API_KEY unset — falling back to demo");
        return new DemoAIProvider();
      }
      const override = process.env.AI_MODEL;
      const models =
        override && !OPENROUTER_FALLBACK_CHAIN.includes(override)
          ? [override, ...OPENROUTER_FALLBACK_CHAIN]
          : OPENROUTER_FALLBACK_CHAIN;
      return new OpenRouterProvider({ apiKey, models });
    }
    case "openai": {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        console.warn("[ai] AI_PROVIDER=openai but OPENAI_API_KEY unset — falling back to demo");
        return new DemoAIProvider();
      }
      return new OpenAICompatibleProvider({
        name: "openai",
        baseUrl: "https://api.openai.com/v1",
        apiKey,
        model: process.env.AI_MODEL || "gpt-4o-mini",
      });
    }
    case "anthropic": {
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) {
        console.warn("[ai] AI_PROVIDER=anthropic but ANTHROPIC_API_KEY unset — falling back to demo");
        return new DemoAIProvider();
      }
      return new AnthropicProvider({ apiKey, model: process.env.AI_MODEL || "claude-haiku-4-5-20251001" });
    }
    case "claude-code": {
      // Refuse outright if pay-per-token API auth is present — this
      // provider exists specifically to stay on the subscription's
      // included usage, never the metered API. Defense in depth on top
      // of ClaudeCodeCliProvider scrubbing these from its own subprocess.
      if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) {
        throw new Error(
          "AI_PROVIDER=claude-code but ANTHROPIC_API_KEY/ANTHROPIC_AUTH_TOKEN is set — unset it " +
            "so this stays on your subscription's included usage instead of the metered API."
        );
      }
      const model = process.env.AI_MODEL?.startsWith("claude") ? process.env.AI_MODEL : "claude-haiku-4-5-20251001";
      return new ClaudeCodeCliProvider({ model });
    }
    case "demo":
    default:
      return new DemoAIProvider();
  }
}
