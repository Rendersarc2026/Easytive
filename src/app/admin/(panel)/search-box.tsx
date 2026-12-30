"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef } from "react";

const TYPING_PAUSE_MS = 300;

/** Searches once typing pauses, or on Enter. The rest of the address stays, but it starts again from the first page. */
export function SearchBox({ q, placeholder }: { q: string; placeholder: string }) {
  const id = useId();
  const router = useRouter();
  const path = usePathname();
  const box = useRef<HTMLInputElement>(null);
  const timer = useRef<number>(undefined);

  // Links and the Back button change it too. Text being typed is left alone.
  useEffect(() => {
    if (box.current && box.current !== document.activeElement) box.current.value = q;
  }, [q]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const search = () => {
    window.clearTimeout(timer.current);
    const query = new URLSearchParams(window.location.search);
    const text = box.current?.value.trim() ?? "";
    if (text === (query.get("q") ?? "")) return;
    query.delete("page");
    if (text) query.set("q", text);
    else query.delete("q");
    router.replace(`${path}${query.size ? `?${query}` : ""}`, { scroll: false });
  };
  return (
    <search>
      <form
        className="pa-find"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <label className="a-label" htmlFor={id}>
          Search
        </label>
        <input
          ref={box}
          className="a-input"
          id={id}
          type="search"
          defaultValue={q}
          onChange={() => {
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(search, TYPING_PAUSE_MS);
          }}
          maxLength={100}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="search"
        />
      </form>
    </search>
  );
}
