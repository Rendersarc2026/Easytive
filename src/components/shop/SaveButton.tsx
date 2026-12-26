"use client";

import { useState } from "react";
import { setSaved, useShop } from "@/lib/shop-client";

export function SaveButton({ slug, name }: { slug: string; name: string }) {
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
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" />
        </svg>
        {on ? "Saved" : "Save"}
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
