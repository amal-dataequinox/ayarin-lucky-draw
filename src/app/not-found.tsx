import Link from "next/link";
export default function NotFound() {
  return (
    <main className="public-page">
      <section className="panel verify-card">
        <h1>Page not found</h1>
        <p className="muted">
          This page is unavailable or its address has changed.
        </p>
        <Link className="link" href="/">
          Open workspace
        </Link>
      </section>
    </main>
  );
}
