"use client";

import { useRef, type ReactNode } from "react";

/**
 * Shows `text` over its button, on hover or keyboard focus. A popover, so a
 * table that scrolls sideways can't cut it off. It repeats the button's own
 * name, so screen readers skip it. Touch screens have no hover, so there the words stand in the button (data-tip, admin.css).
 */
export function Tip({ text, children }: { text: string; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);

  const hide = () => {
    if (tip.current?.matches(":popover-open")) tip.current.hidePopover();
  };
  const show = () => {
    if (!box.current || !tip.current?.showPopover) return;
    if (!tip.current.matches(":popover-open")) tip.current.showPopover();
    const on = box.current.getBoundingClientRect();
    const { width, height } = tip.current.getBoundingClientRect();
    // Above the button, or below it at the top of the window, and never past the sides.
    const top = on.top >= height ? on.top - height : on.bottom;
    const left = Math.max(4, Math.min(on.left + (on.width - width) / 2, document.documentElement.clientWidth - width - 4));
    Object.assign(tip.current.style, { top: `${top}px`, left: `${left}px` });
    window.addEventListener("scroll", hide, { capture: true, once: true });
  };
  return (
    <span
      ref={box}
      className="a-tipbox"
      onPointerEnter={(e) => e.pointerType !== "touch" && show()}
      onPointerLeave={hide}
      onFocus={(e) => e.target.matches(":focus-visible") && show()}
      onBlur={hide}
    >
      {children}
      <span ref={tip} className="a-tip" popover="auto" aria-hidden>
        <span>{text}</span>
      </span>
    </span>
  );
}
