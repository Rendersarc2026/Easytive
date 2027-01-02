"use client";

import { useShopText } from "@/components/shop/ShopText";

// Shown when the store API can't be reached and there's no saved copy of the page.
export default function ShopError({ reset }: { error: Error; reset: () => void }) {
  const { t } = useShopText();
  return (
    <div className="wrap shop-empty" role="alert">
      <h1>{t.errorTitle}</h1>
      <p>{t.errorText}</p>
      <button className="btn btn-dark" type="button" onClick={reset}>
        {t.tryAgain}
      </button>
    </div>
  );
}
