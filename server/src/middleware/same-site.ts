import type { RequestHandler } from "express";
import { ApiError } from "./errors.js";

/**
 * Refuses changes sent by a page on another website, which would arrive with
 * the shopper's cookies. Browsers say where a request came from; anything that
 * is not a browser sends neither header, and brings no one else's cookies.
 */
export function sameSiteOnly(siteUrl: string): RequestHandler {
  const { origin: own } = new URL(siteUrl);
  return (req, _res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      const site = req.get("sec-fetch-site");
      const origin = req.get("origin");
      if (site ? site !== "same-origin" : origin !== undefined && origin !== own) throw new ApiError(403, "wrong_site", "This request came from another website.");
    }
    next();
  };
}
