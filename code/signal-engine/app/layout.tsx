import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./globals.css";
import { SiteNav } from "@/components/SiteNav";
import { isAdmin } from "@/lib/auth-server";
import { logout } from "@/lib/auth-actions";
import { isSupabaseConfigured } from "@/lib/supabase";

const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Signal Engine — find who's worth a call right now", template: "%s · Signal Engine" },
  description:
    "Watches public signals — funding, hiring, new subdomains, new repos, changed pricing pages — and ranks the companies worth contacting right now, with the evidence for each.",
  openGraph: { type: "website", siteName: "Signal Engine" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F4EF" },
    { media: "(prefers-color-scheme: dark)", color: "#141311" },
  ],
};

function Mark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden>
      <rect width="26" height="26" rx="8" className="fill-accent" />
      <path d="M4.5 14.5h4l2.5-6 4 11 2.5-7 1.5 2h3" stroke="rgb(var(--accent-ink))" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const admin = await isAdmin();
  const live = isSupabaseConfigured();

  const items = [
    { href: "/dashboard", label: "Overview" },
    { href: "/accounts", label: "Accounts" },
    { href: "/changes", label: "What changed" },
    ...(admin ? [{ href: "/icp", label: "Ideal customer" }, { href: "/admin", label: "Runs" }] : []),
  ];

  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-screen">
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-page flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 md:px-8">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <Mark />
              <span className="font-display text-[1.65rem] leading-none">Signal Engine</span>
            </Link>

            <div className="order-3 w-full md:order-none md:w-auto md:flex-1">
              <SiteNav items={items} />
            </div>

            <div className="ml-auto flex items-center gap-3 text-sm md:ml-0">
              <span
                className="chip bg-sunken text-muted"
                title={live ? "Reading from the connected database" : "Fictional companies, for demonstration only"}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-accent" : "bg-faint"}`} />
                {live ? "Live data" : "Sample data"}
              </span>
              {admin ? (
                <form action={logout}>
                  <button className="text-muted transition hover:text-ink">Sign out</button>
                </form>
              ) : (
                <Link href="/login" className="text-muted transition hover:text-ink">
                  Owner sign in
                </Link>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-page px-5 py-10 md:px-8 md:py-14">{children}</main>

        <footer className="mx-auto max-w-page px-5 pb-12 pt-4 text-sm text-faint md:px-8">
          Every claim links to the public page it came from. Nothing here is guessed.
        </footer>
      </body>
    </html>
  );
}
