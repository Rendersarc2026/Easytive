"use client";

import Image, { type StaticImageData } from "next/image";
import { type CSSProperties, type MouseEvent, useEffect, useRef, useState } from "react";
import type { Dict } from "@/i18n";
// Flags from flag-icons (MIT, src/assets/flags/LICENSE). Pictures, not emoji: Windows has no flag emoji.
import ae from "@/assets/flags/ae.svg";
import bh from "@/assets/flags/bh.svg";
import eu from "@/assets/flags/eu.svg";
import india from "@/assets/flags/in.svg";
import kw from "@/assets/flags/kw.svg";
import mu from "@/assets/flags/mu.svg";
import om from "@/assets/flags/om.svg";
import qa from "@/assets/flags/qa.svg";
import re from "@/assets/flags/re.svg";
import sa from "@/assets/flags/sa.svg";
import us from "@/assets/flags/us.svg";
import za from "@/assets/flags/za.svg";

type Text = Dict["country"];
type Country = keyof Text["names"];

/** In the order they are listed; "Other" is a link below them. */
const PLACES: { code: Country; flag: StaticImageData }[] = [
  { code: "in", flag: india },
  { code: "ae", flag: ae },
  { code: "sa", flag: sa },
  { code: "qa", flag: qa },
  { code: "kw", flag: kw },
  { code: "bh", flag: bh },
  { code: "om", flag: om },
  { code: "za", flag: za },
  { code: "mu", flag: mu },
  { code: "re", flag: re },
  { code: "us", flag: us },
  { code: "eu", flag: eu },
];

const ASK_AFTER_MS = 2_000;

// Set in this tab once the question has been shown, so a reload doesn't ask again. The browser
// forgets it when the tab closes. Storage can be switched off, and then a reload asks again.
const SHOWN_KEY = "country-asked";

/** True in a tab where the site was newly opened. False for a page opened from a link inside the site. */
function isNewVisit() {
  if (document.referrer.startsWith(`${location.origin}/`)) return false;
  try {
    return sessionStorage.getItem(SHOWN_KEY) === null;
  } catch {
    return true;
  }
}

function markAsked() {
  try {
    sessionStorage.setItem(SHOWN_KEY, "1");
  } catch {
    // Nothing else depends on it.
  }
}

/**
 * "Where are you from?", asked once in every new tab, 2 seconds after the site opens.
 * Only for show: the site does not store, send or use the answer. (Microsoft Clarity may record
 * the click like any other; the privacy policy says so.)
 */
export function CountryPrompt({ text }: { text: Text }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!isNewVisit()) return;
    const timer = setTimeout(() => setAsking(true), ASK_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!asking || !d || d.open) return;
    markAsked();
    d.showModal();
    // The question itself, so it is read out first and no button looks preselected.
    title.current?.focus();
  }, [asking]);

  const close = () => dialog.current?.close();

  // Safari doesn't have closedby="any" (close on a click outside) yet.
  const closeOutside = (e: MouseEvent<HTMLDialogElement>) => {
    if ("closedBy" in HTMLDialogElement.prototype || e.target !== e.currentTarget) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) e.currentTarget.close();
  };

  // Not in the page until it's needed, so the flags aren't downloaded before then.
  if (!asking) return null;
  return (
    <dialog ref={dialog} className="country" aria-labelledby="country-title" onClick={closeOutside} {...{ closedby: "any" }}>
      <button className="country-x" type="button" aria-label={text.close} onClick={close}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </button>
      <h2 id="country-title" ref={title} tabIndex={-1}>
        {text.title}
      </h2>
      {/* Any choice just closes the box. --i: the places appear one after another (site.css). */}
      <ul>
        {PLACES.map(({ code, flag }, i) => (
          <li key={code} style={{ "--i": i } as CSSProperties}>
            <button type="button" onClick={close}>
              <Image src={flag} alt="" width={24} height={18} unoptimized />
              {text.names[code]}
            </button>
          </li>
        ))}
      </ul>
      <button className="country-other" type="button" onClick={close}>
        {text.names.other}
      </button>
    </dialog>
  );
}
