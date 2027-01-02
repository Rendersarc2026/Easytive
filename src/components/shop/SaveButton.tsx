"use client";

import { useState } from "react";
import { setSaved, useShop } from "@/lib/shop-client";
import { HeartIcon } from "./icons";
import { useShopText } from "./ShopText";

export function SaveButton({ slug, name }: { slug: string; name: string }) {
  const { t } = useShopText();
  const { saved, status } = useShop();
  const [problem, setProblem] = useState("");
  const on = saved.includes(slug);
  const toggle = async () => {
    setProblem("");
    await setSaved(slug, !on).catch((err: Error) => setProblem(err.message));
  };
  return (
    <>
      <button className="save-btn" type="button" aria-pressed={on} onClick={toggle} disabled={status === "loading"}>
        <HeartIcon filled={on} />
        {on ? t.saved : t.save}
        <span className="sr"> {name}</span>
      </button>
      {problem && (
        <p className="form-problem" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
