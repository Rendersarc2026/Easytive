"use client";

// Shown when the store API can't be reached and there's no saved copy of the page.
export default function ShopError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="wrap shop-empty" role="alert">
      <h1>The shop didn’t load</h1>
      <p>Check your connection, then try again. If it keeps happening, message us on WhatsApp.</p>
      <button className="btn btn-dark" type="button" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
