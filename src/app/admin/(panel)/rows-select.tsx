"use client";

import { useRouter } from "next/navigation";
import { useId, useOptimistic, useTransition } from "react";
import { ROWS_COOKIE } from "@/lib/rows";

const remember = (size: number) => {
  document.cookie = `${ROWS_COOKIE}=${size}; path=/admin; max-age=31536000; samesite=strict`;
};

type Props = { of: string; size: number; options: { size: number; href: string }[]; stay?: boolean };

/** How many rows to show. The choice is kept for every table in the admin. */
export function RowsSelect({ of, size, options, stay }: Props) {
  const id = useId();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(size);
  return (
    <>
      <label htmlFor={id}>
        Rows<span className="a-sr"> of {of} on a page</span>
      </label>
      <select
        id={id}
        value={shown}
        onChange={(e) => {
          const picked = options.find((o) => o.size === Number(e.target.value));
          if (!picked) return;
          remember(picked.size);
          startTransition(() => {
            setShown(picked.size);
            router.replace(picked.href, { scroll: !stay });
          });
        }}
      >
        {options.map((o) => (
          <option key={o.size}>{o.size}</option>
        ))}
      </select>
    </>
  );
}
