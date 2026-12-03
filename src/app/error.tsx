"use client";
import { Button } from "@/components/ledger/core";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="public-page">
      <section className="panel verify-card">
        <h1>Something went wrong</h1>
        <p className="muted">
          Your saved records are safe. Reload this view to try again.
        </p>
        <Button onPress={reset}>Try again</Button>
      </section>
    </main>
  );
}
