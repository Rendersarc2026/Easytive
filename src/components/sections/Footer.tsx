"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { socials } from "@/data/site";
import { HomeLink } from "@/components/HomeLink";
import { SocialIcon } from "@/components/icons";

// The Easy Letter sign-up. Hidden until sign-ups are really stored (the form
// only shows a "preview" note); flip to true once it saves emails, and update
// the privacy policy (app/privacy) to match.
const SHOW_NEWSLETTER = false;

export function Footer() {
  const [note, setNote] = useState("");
  return (
    <footer className="site-foot">
      <div className="wrap">
        <div className="ftop solo">
          <div className="fbrand">
            <Image src="/easytive-logo-small.png" alt="Easytive" width={480} height={105} unoptimized />
            <ul className="fsocial" aria-label="Easytive on social media">
              {socials.map((s) => (
                <li key={s.name}>
                  <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`Easytive on ${s.name}`}>
                    <SocialIcon name={s.name} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
          {SHOW_NEWSLETTER && (
          <div className="fnews" id="letter">
            <h2>The Easy Letter</h2>
            <p>One short email a fortnight on bladder health, hydration and habits.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setNote("Thank you. This is a website preview, so sign-ups are not collected yet.");
              }}
            >
              <label htmlFor="email" className="sr">
                Email address
              </label>
              <input id="email" type="email" required placeholder="Email address" autoComplete="email" />
              <button className="btn" type="submit">
                Subscribe
              </button>
            </form>
            <div className="fnote" aria-live="polite">
              {note}
            </div>
          </div>
          )}
        </div>
        <div className="fine">
          <p>
            The information provided by <HomeLink /> on this website, including our blog, is intended for general awareness and
            educational purposes only. It is not intended to diagnose, treat, cure or prevent any disease, or serve as a substitute for
            professional medical advice. Always consult a qualified healthcare professional regarding any medical condition or before
            starting any supplement. In case of an emergency, seek immediate medical attention.
          </p>
          <div className="flegal">
            <Link href="/contact">Contact us</Link>
            <Link href="/privacy">Privacy policy</Link>
            <Link href="/terms">Terms and conditions</Link>
            <span>© 2026 <HomeLink /></span>
          </div>
        </div>
      </div>
    </footer>
  );
}
