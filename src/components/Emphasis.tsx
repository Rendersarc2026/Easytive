import { Fragment } from "react";
import { linkBrand } from "./HomeLink";

/** Renders admin-edited text, showing *word* in italics (as <em>). "Easytive" links home; everything else is plain text. */
export function Emphasis({ text }: { text: string }) {
  return text.split(/\*([^*]+)\*/).map((part, i) => (i % 2 === 1 ? <em key={i}>{linkBrand(part)}</em> : <Fragment key={i}>{linkBrand(part)}</Fragment>));
}
