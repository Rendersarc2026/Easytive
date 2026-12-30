import type { ReactNode } from "react";

// The store's line icons (24×24, currentColor). Decorative: the control around each one carries its name.

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const PersonIcon = ({ filled = false }: { filled?: boolean }) => (
  <Icon>
    <g fill={filled ? "currentColor" : "none"}>
      <circle cx="12" cy="8" r="3.75" />
      <path d="M4.75 20c.5-4 3.4-6.25 7.25-6.25S18.75 16 19.25 20z" />
    </g>
  </Icon>
);

export const HeartIcon = ({ filled = false }: { filled?: boolean }) => (
  <Icon>
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z" fill={filled ? "currentColor" : "none"} />
  </Icon>
);

export const BagIcon = () => (
  <Icon>
    <path d="M5.5 8.25h13l1 12h-15z" />
    <path d="M8.75 10.75V7a3.25 3.25 0 0 1 6.5 0v3.75" />
  </Icon>
);

/** An eye, struck through while `off`. */
export const EyeIcon = ({ off = false }: { off?: boolean }) => (
  <Icon>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="3" />
    {off && <path d="M4 20 20 4" />}
  </Icon>
);
