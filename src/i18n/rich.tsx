import { Fragment, type ReactNode } from "react";

type Part = ReactNode | ((words: string) => ReactNode);

/**
 * A text with elements in it: "{photo}" is replaced by an element, and
 * "<a>Sign in</a>" is given to a function that wraps the words.
 *
 *   rich(t.haveAccount, { a: (words) => <a href="/account">{words}</a> })
 */
export function rich(text: string, parts: Record<string, Part>): ReactNode {
  return text.split(/(\{\w+\}|<\w+>[^<]*<\/\w+>)/).map((piece, i) => {
    const [, name, words] = /^(?:\{(\w+)\}|<\w+>)/.test(piece) ? (/^<(\w+)>([^<]*)</.exec(piece) ?? [null, piece.slice(1, -1), ""]) : [];
    const part = name ? parts[name] : undefined;
    return <Fragment key={i}>{part === undefined ? piece : typeof part === "function" ? part(words ?? "") : part}</Fragment>;
  });
}
