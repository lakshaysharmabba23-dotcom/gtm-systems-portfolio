import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, isValidAdminToken } from "@/lib/auth";

/** Everything that writes data or spends compute/API credits requires the
 * owner session. Dashboard, accounts and account detail stay public. */
export async function middleware(req: NextRequest) {
  if (await isValidAdminToken(req.cookies.get(ADMIN_COOKIE)?.value)) return NextResponse.next();

  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in as the owner to do this." }, { status: 401 });
  }
  const login = req.nextUrl.clone(); // keeps the base path
  login.pathname = "/login";
  login.search = "";
  login.searchParams.set("next", req.nextUrl.pathname);
  return NextResponse.redirect(login);
}

export const config = {
  runtime: "nodejs", // Vercel services do not support the Edge runtime
  matcher: ["/admin/:path*", "/icp/:path*", "/api/pipeline", "/api/icp-research"],
};
