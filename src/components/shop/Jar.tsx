import { Logo } from "@/components/Logo";

/**
 * The matte grey jar, drawn, for a product with no photo yet. The label is real
 * text, but the name is always beside it on the page, so it's hidden from screen readers.
 */
export function Jar({ name, descriptor, pack }: { name: string; descriptor: string; pack?: string }) {
  return (
    <div className="jar" dir="ltr" aria-hidden="true">
      <div className="jar-lid" />
      <div className="jar-body">
        <Logo />
        <b>{name}</b>
        <span>{descriptor}</span>
        {pack && <small>{pack}</small>}
      </div>
    </div>
  );
}
