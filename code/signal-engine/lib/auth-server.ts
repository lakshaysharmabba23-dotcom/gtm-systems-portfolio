import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ADMIN_COOKIE, isValidAdminToken } from "@/lib/auth";

export async function isAdmin(): Promise<boolean> {
  return isValidAdminToken((await cookies()).get(ADMIN_COOKIE)?.value);
}

/** For route handlers and server actions — middleware already blocks the
 * paths, this is the second lock in case a matcher is ever edited wrong. */
export async function requireAdminResponse(): Promise<NextResponse | null> {
  if (await isAdmin()) return null;
  return NextResponse.json({ error: "Sign in as the owner to do this." }, { status: 401 });
}
