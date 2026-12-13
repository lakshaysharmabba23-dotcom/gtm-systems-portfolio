/** Generic retry with exponential backoff. Used around any per-company
 * network call (enrichment, AI) so a transient failure or rate limit on
 * one company doesn't need bespoke handling at every call site. */
export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: { retries?: number; baseDelayMs?: number; label?: string } = {}
): Promise<T> {
  const retries = opts.retries ?? 2;
  const baseDelayMs = opts.baseDelayMs ?? 500;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === retries) break;
      const delay = baseDelayMs * 2 ** attempt;
      console.warn(
        `[retry] ${opts.label ?? "call"} failed (attempt ${attempt + 1}/${retries + 1}), retrying in ${delay}ms: ${(err as Error).message}`
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

/** Resolves with `fallback` if `work` takes longer than `ms`, and always
 * clears its timer, so nothing is left running once the work is done. */
export function withCap<T>(work: Promise<T>, ms: number, fallback: T, onTimeout?: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => {
      onTimeout?.();
      resolve(fallback);
    }, ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}
