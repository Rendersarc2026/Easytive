import type { ReactNode } from "react";

// Hidden from session recordings, for a visitor whose recording began on another
// page (Analytics.tsx starts none here).
export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="wrap" data-clarity-mask="true">
      {children}
    </div>
  );
}
