"use client";

import { useState } from "react";
import type { Dict } from "@/i18n";

/** The Easy Letter sign-up in the footer. Shows a note only; nothing is stored yet. */
export function NewsletterForm({ text }: { text: Dict["newsletter"] }) {
  const [note, setNote] = useState("");
  return (
    <div className="fnews" id="letter">
      <h2>{text.title}</h2>
      <p>{text.text}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setNote(text.preview);
        }}
      >
        <label htmlFor="email" className="sr">
          {text.email}
        </label>
        <input id="email" type="email" required placeholder={text.email} autoComplete="email" />
        <button className="btn" type="submit">
          {text.submit}
        </button>
      </form>
      <div className="fnote" aria-live="polite">
        {note}
      </div>
    </div>
  );
}
