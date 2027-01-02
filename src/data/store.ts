// Content for the About page.
//
// Defaults live in site.ts. Sections edited in the admin earlier are stored in
// easytive.site_content (one row per section, only active rows are read);
// getSiteData() merges them over the defaults, cached under the "site-content"
// tag. Blog posts are separate: see blog.ts.

import { cacheLife, cacheTag } from "next/cache";
import { getDict } from "@/i18n";
import type { Lang } from "@/i18n/config";
import { db } from "@/lib/db";
import { isMediaPath } from "@/lib/media-path";
import { aboutCopy, type AboutCopy, doctors as defaultDoctors } from "./site";

/** `photo` is the /media path of an uploaded headshot. */
type Doctor = { name: string; role: string; reviews: string; photo?: string };
/** A board member as the pages get it: the photo checked and resolved. */
export type DoctorCard = { name: string; role: string; reviews: string; image?: { src: string; alt: string } };

// ---- Saved sections ------------------------------------------------------------

type Overrides = { about?: Partial<AboutCopy>; doctors?: Doctor[] };

// The sections read, and the JSON kind each must be stored as. A row in the
// wrong shape is ignored (the default shows), so one bad row can't break a page.
const SHAPES: Record<keyof Overrides, "array" | "object"> = { about: "object", doctors: "array" };

async function readOverrides(): Promise<Overrides> {
  const rows = await db()<{ key: string; value: unknown }[]>`
    select key, value from easytive.site_content where is_active and key = any(${Object.keys(SHAPES)})
  `;
  const o: Record<string, unknown> = {};
  for (const { key, value } of rows) {
    const shape = SHAPES[key as keyof Overrides];
    const ok = shape === "array" ? Array.isArray(value) : typeof value === "object" && value !== null && !Array.isArray(value);
    if (ok) o[key] = value;
    else console.warn(`site_content: ignoring "${key}", stored value has the wrong shape`);
  }
  return o as Overrides;
}

// ---- Public, cached content for pages ---------------------------------------------

export type SiteData = { about: AboutCopy; doctors: DoctorCard[] };

function siteDataOf(o: Overrides): SiteData {
  return {
    about: {
      ...aboutCopy,
      ...(o.about ?? {}),
      // Blank entries (left over from an earlier editor) would render as empty cards.
      story: (o.about?.story ?? aboutCopy.story).filter((p) => p.trim()),
      principles: (o.about?.principles ?? aboutCopy.principles).filter((p) => p.title?.trim() || p.body?.trim()).map((p) => ({ ...p })),
    },
    doctors: (o.doctors ?? defaultDoctors).map((d: Doctor) => ({
      name: d.name,
      role: d.role,
      reviews: d.reviews,
      image: d.photo && isMediaPath(d.photo) ? { src: d.photo, alt: d.name } : undefined,
    })),
  };
}

/**
 * About page content in a language. Cached; tag "site-content". Saved sections are English,
 * so the Arabic text always comes from i18n/ar.ts.
 */
export async function getSiteData(lang: Lang): Promise<SiteData> {
  "use cache";
  cacheLife("hours");
  cacheTag("site-content");
  const data = siteDataOf(await readOverrides());
  return lang === "ar" ? { ...data, about: getDict("ar").about.copy } : data;
}

/** When the saved About section was last edited (ISO), or undefined if there is none. For the sitemap. */
export async function getAboutSavedAt(): Promise<string | undefined> {
  "use cache";
  cacheLife("hours");
  cacheTag("site-content");
  const [row] = await db()<{ updated_at: string }[]>`
    select to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
    from easytive.site_content where is_active and key = 'about'
  `;
  return row?.updated_at;
}
