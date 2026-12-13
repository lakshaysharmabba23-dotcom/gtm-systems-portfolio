/** Shared by middleware (edge runtime) and server code, so it sticks to
 * Web Crypto. A single owner password (ADMIN_PASSWORD) gates everything
 * that writes or spends money: running the pipeline, searching a new
 * company, editing the ICP. Read-only pages stay public.
 *
 * Unset ADMIN_PASSWORD means "open" on a developer's machine and
 * "locked for everyone" in production — a public deploy must never
 * default to letting strangers trigger runs. */
export const ADMIN_COOKIE = "gtm_admin";
const TOKEN_MESSAGE = "gtm-admin-session-v1";

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** "open" = no password set and not production, so local dev just works. */
export function adminIsOpen(): boolean {
  return !process.env.ADMIN_PASSWORD && process.env.NODE_ENV !== "production";
}

export function adminIsConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD);
}

export async function createAdminToken(): Promise<string | null> {
  const secret = process.env.ADMIN_PASSWORD;
  return secret ? hmac(secret, TOKEN_MESSAGE) : null;
}

export async function isValidAdminToken(token: string | undefined): Promise<boolean> {
  if (adminIsOpen()) return true;
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret || !token) return false;
  return safeEqual(token, await hmac(secret, TOKEN_MESSAGE));
}

export async function passwordMatches(input: string): Promise<boolean> {
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) return false;
  // Compare HMACs of both so the comparison is constant-length and constant-time.
  return safeEqual(await hmac(secret, input), await hmac(secret, secret));
}

/** Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. With no secret
 * set, only a developer's machine may call the cron route. */
export function isCronAuthorized(authorization: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  return Boolean(authorization) && safeEqual(authorization!, `Bearer ${secret}`);
}
