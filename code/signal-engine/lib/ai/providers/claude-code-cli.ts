import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { AIProvider } from "@/lib/types";

const execFileAsync = promisify(execFile);

interface ClaudeCliResult {
  is_error: boolean;
  result: string;
  total_cost_usd: number;
}

/** Uses the Claude Code CLI in headless mode (`claude -p`), authenticated
 * via the user's own Pro/Max subscription login — never the pay-per-token
 * Anthropic API. Genuinely $0 marginal cost per call: it draws on the
 * subscription's included usage instead of billing per token.
 *
 * Only works for LOCAL runs on a machine where `claude auth login` has
 * been completed — there is no login session inside a cloud worker (e.g.
 * Trigger.dev's cloud runner), so this provider will fail there and the
 * caller falls back to the free demo/heuristic path automatically. */
export class ClaudeCodeCliProvider implements AIProvider {
  name = "claude-code-cli";
  private model: string;

  constructor(opts: { model: string }) {
    this.model = opts.model;
  }

  async complete(input: { system: string; prompt: string }): Promise<{ text: string; cost_usd: number }> {
    // Scrub any API-key auth from the subprocess env so this can only
    // ever go through the CLI's subscription login — never accidentally
    // bill the pay-per-token API if ANTHROPIC_API_KEY happens to be set
    // somewhere in the parent process's environment.
    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY;
    delete env.ANTHROPIC_AUTH_TOKEN;

    const args = [
      "-p",
      input.prompt,
      "--output-format",
      "json",
      "--model",
      this.model,
      "--system-prompt",
      input.system,
      "--max-turns",
      "1",
      "--restricted",
      "--permission-mode",
      "bypassPermissions",
    ];

    let stdout: string;
    try {
      ({ stdout } = await execFileAsync("claude", args, {
        env,
        timeout: 60_000,
        maxBuffer: 10 * 1024 * 1024,
      }));
    } catch (err) {
      throw new Error(`claude CLI failed to run: ${(err as Error).message}`);
    }

    const parsed = JSON.parse(stdout) as ClaudeCliResult;
    if (parsed.is_error) {
      throw new Error(`claude CLI error: ${parsed.result}`);
    }
    // total_cost_usd is the CLI's API-equivalent estimate, not an actual
    // charge on a subscription plan — report the real cost, which is $0.
    return { text: parsed.result, cost_usd: 0 };
  }
}
