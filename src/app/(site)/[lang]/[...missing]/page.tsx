import { notFound } from "next/navigation";

// Any public address that isn't a page. It exists so the 404 page is shown in the
// visitor's language: a not-found.tsx alone only answers notFound() calls.
export default function MissingPage() {
  notFound();
}
