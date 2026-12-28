import { NextResponse, type NextRequest } from "next/server";
import { LANG_COOKIE } from "@/i18n/config";
import { routeFor } from "@/i18n/routing";
import { ADMIN_COOKIE, looksLikeSessionToken } from "@/lib/session";
import { SITE_URL_AE } from "@/lib/site";

// Runs before a page is rendered. Two jobs:
//  - /admin: the outer fence (adminFence).
//  - every public page: choose the language (i18n/routing.ts).

const ADMIN_OPEN_PATHS = new Set(["/admin/login"]);

const ARABIC_HOST = SITE_URL_AE ? new URL(SITE_URL_AE).host : null;

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return adminFence(request);

  const route = routeFor({
    pathname,
    host: request.headers.get("host") ?? "",
    cookie: request.cookies.get(LANG_COOKIE)?.value,
    method: request.method,
    arabicHost: ARABIC_HOST,
  });
  if (route.type === "next") return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = route.path;

  const response = NextResponse.redirect(url);
  // The answer depends on the visitor, so no cache may keep it.
  response.headers.set("Cache-Control", "private, no-store");
  if (route.save) {
    response.cookies.set(LANG_COOKIE, route.save, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", secure: url.protocol === "https:" });
  }
  return response;
}

// A request with no plausible session cookie is sent to the login page straight away.
//
// This is deliberately only a shape check. The real decision (is this token in
// the database, unexpired, and its account enabled?) is made on every page and
// in every server action by lib/auth.ts, which is what actually protects the
// data. Keeping the database out of the proxy keeps it fast, and a forged
// cookie that passes here still gets nothing.
function adminFence(request: NextRequest) {
  if (!ADMIN_OPEN_PATHS.has(request.nextUrl.pathname) && !looksLikeSessionToken(request.cookies.get(ADMIN_COOKIE)?.value)) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }

  const response = NextResponse.next();
  // Signed-in pages must never be stored by a shared cache or indexed.
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  // Everything except build files, photos, API routes and files (a dot in the last part: /robots.txt, /og-logo.png).
  matcher: ["/((?!_next/|media/|api/|[^/]*\\.[^/]*$).*)"],
};
