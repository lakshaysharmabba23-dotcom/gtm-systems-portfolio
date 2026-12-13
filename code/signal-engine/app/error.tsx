"use client";

import { EmptyState } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState title="Something went wrong" action={<button onClick={reset} className="btn-primary">Try again</button>}>
      The page failed to load. This is usually a brief database hiccup — trying again normally fixes it.
    </EmptyState>
  );
}
