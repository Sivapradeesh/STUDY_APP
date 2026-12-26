"use client";

/** Replaces the root layout when it fails, so it can't rely on global styles or the theme. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#f7fafa",
          color: "#1b2329",
        }}
      >
        <title>Something went wrong · Pulsera</title>
        <div style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ margin: "0 0 20px", color: "#54636b", lineHeight: 1.5 }}>
            Pulsera couldn&apos;t load. Your data is safe. Check your connection and try again.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ border: 0, borderRadius: 10, padding: "10px 18px", background: "#007b71", color: "#fff", fontSize: 15, cursor: "pointer" }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
