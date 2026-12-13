"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, createAdminToken, passwordMatches } from "@/lib/auth";

export async function login(_prev: { error: string } | null, formData: FormData): Promise<{ error: string } | null> {
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/dashboard");
  // Only ever redirect inside this site.
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  if (!(await passwordMatches(password))) {
    await new Promise((r) => setTimeout(r, 600)); // slows down password guessing
    return { error: "That password isn't right." };
  }

  const token = await createAdminToken();
  if (!token) return { error: "No ADMIN_PASSWORD is set on the server." };
  (await cookies()).set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect(safeNext);
}

export async function logout(): Promise<void> {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect("/dashboard");
}
