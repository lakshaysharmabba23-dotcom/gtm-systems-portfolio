import { adminIsConfigured, adminIsOpen } from "@/lib/auth";
import { LoginForm } from "@/app/login/LoginForm";

export const metadata = { title: "Owner sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6 py-10">
      <div>
        <h1 className="font-display text-4xl">Owner sign in</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          Anyone can browse the accounts. Running scans, looking up companies and editing the ideal customer are limited to the owner.
        </p>
      </div>
      {adminIsConfigured() ? (
        <LoginForm next={next ?? "/dashboard"} />
      ) : (
        <p className="card p-5 text-[15px] leading-relaxed text-muted">
          {adminIsOpen()
            ? "No password is set, so everything is open on this machine."
            : "No ADMIN_PASSWORD is set on the server, so the owner controls are switched off. Add it in the host's environment variables and redeploy."}
        </p>
      )}
    </div>
  );
}
