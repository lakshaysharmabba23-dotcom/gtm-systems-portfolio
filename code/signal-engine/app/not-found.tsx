import Link from "next/link";
import { EmptyState } from "@/components/ui";

export default function NotFound() {
  return (
    <EmptyState title="That page doesn't exist" action={<Link href="/dashboard" className="btn-primary">Back to overview</Link>}>
      The link may be old, or the account was removed.
    </EmptyState>
  );
}
