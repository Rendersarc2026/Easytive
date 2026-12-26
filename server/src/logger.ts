import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { pino, type DestinationStream, type Logger } from "pino";
import { pinoHttp } from "pino-http";

export const createLogger = (level: string, destination?: DestinationStream): Logger => pino({ level }, destination);

/**
 * One line per request, and a request ID shared by the log, the X-Request-Id
 * header and error bodies. Headers and query strings are left out on purpose:
 * they carry session cookies, tokens and personal details.
 */
export const requestLogger = (logger: Logger): RequestHandler =>
  pinoHttp({
    logger,
    genReqId: (_req, res) => {
      const id = randomUUID();
      res.setHeader("X-Request-Id", id);
      return id;
    },
    serializers: {
      req: (req: { id: string; method: string; url: string }) => ({ id: req.id, method: req.method, path: req.url.split("?")[0] }),
      res: (res: { statusCode: number }) => ({ status: res.statusCode }),
    },
  });
