import { Router } from "express";
import type { Db } from "../../db.js";
import { ApiError } from "../../middleware/errors.js";
import { endpoint } from "../../middleware/validate.js";

/** For the host's uptime checks: 200 only if the API can reach its database. */
export function healthRoutes(db: Db): Router {
  const router = Router();
  router.get(
    "/",
    endpoint({}, async (_input, req, res) => {
      try {
        await db.$queryRaw`select 1`;
      } catch (err) {
        req.log.error({ err }, "health check: database unavailable");
        throw new ApiError(503, "database_unavailable", "The service is temporarily unavailable.");
      }
      res.json({ status: "ok" });
    }),
  );
  return router;
}
