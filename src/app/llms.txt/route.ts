import { getPublicPage, MAX_PAGE } from "@/data/blog";
import { getDict } from "@/i18n";
import { absoluteUrl, langUrl, SITE_NAME } from "@/lib/site";

// /llms.txt (llmstxt.org): a short Markdown map of the site for AI tools.
// Follows the blog cache, like the sitemap.
export async function GET() {
  const { posts } = await getPublicPage("en", null, MAX_PAGE);
  const line = (title: string, path: string, note?: string) => `- [${title}](${absoluteUrl(path)})${note ? `: ${note}` : ""}`;
  const text = [
    `# ${SITE_NAME}`,
    "",
    `> ${getDict("en").meta.brand}`,
    "",
    "## Pages",
    "",
    line("Home", "/"),
    line("About Easytive", "/about"),
    line("The Easy Journal", "/journal", "doctor-written articles on urinary health"),
    line("Contact", "/contact"),
    `- [Easytive in Arabic](${langUrl("ar", "/")}): العربية`,
    "",
    "## The Easy Journal",
    "",
    ...posts.map((p) => line(p.title, `/journal/${p.slug}`, p.subtitle || undefined)),
    "",
  ].join("\n");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
