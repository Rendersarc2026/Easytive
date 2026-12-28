"use server";

import type { MorePage } from "@/components/InfiniteMore";
import { PostCard } from "@/components/PostCard";
import { getPublicPage, isCursor, PAGE_SIZE } from "@/data/blog";
import { isLang, type Lang } from "@/i18n/config";

/** Next page of /journal in a language, as rendered cards (infinite scroll). Only published posts; cached like the page. */
export async function loadMorePostsAction(lang: Lang, cursor: string, limit: number = PAGE_SIZE): Promise<MorePage> {
  // Callable by anyone, with anything.
  if (!isLang(lang) || !isCursor(cursor)) return { items: null, next: null };
  const page = await getPublicPage(lang, cursor, limit);
  return { items: page.posts.map((p) => <PostCard key={p.slug} lang={lang} post={p} />), next: page.next };
}
