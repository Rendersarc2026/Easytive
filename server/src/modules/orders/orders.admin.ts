import { Router } from "express";
import { z } from "zod";
import { adminId } from "../../middleware/admin-session.js";
import { ApiError } from "../../middleware/errors.js";
import { endpoint, pageNumber, pageSize } from "../../middleware/validate.js";
import type { StoreServices } from "../checkout/checkout.routes.js";
import { invoicePdf } from "../invoices/pdf.js";
import { idParams } from "../products/products.schema.js";
import { readSettings, saveSettings, settingsShape } from "../settings/settings.service.js";
import { adminOrder, listOrders, ORDER_FILTERS } from "./orders.service.js";
import { resend } from "./messages.js";
import { answerBody, answerRequest } from "./requests.js";
import { sendRefunds, stepBody, takeStep } from "./steps.js";

const listQuery = z.object({ q: z.string().trim().max(100).optional(), customer: z.string().trim().toLowerCase().max(254).optional(), filter: z.enum(ORDER_FILTERS).optional(), page: pageNumber, size: pageSize });

/** Mounted behind requireAdmin. */
export function adminOrderRoutes(services: StoreServices): Router {
  const { db } = services;
  const router = Router();
  router.get("/orders", endpoint({ query: listQuery }, async ({ query }, _req, res) => void res.json(await listOrders(db, query))));
  router.get("/orders/:id", endpoint({ params: idParams }, async ({ params }, _req, res) => void res.json({ order: await adminOrder(db, params.id) })));
  router.post(
    "/orders/:id/step",
    endpoint({ params: idParams, body: stepBody }, async ({ params: { id }, body }, _req, res) => {
      await takeStep(db, id, body, adminId(res));
      // The cancelling stands either way: money that can't be sent now stays marked as due.
      const refundFailed = (body.action === "cancel" || body.action === "return") && !(await sendRefunds(services, id, adminId(res)));
      res.json({ order: await adminOrder(db, id), refundFailed });
    }),
  );
  router.post(
    "/orders/:id/request",
    endpoint({ params: idParams, body: answerBody }, async ({ params, body }, _req, res) => {
      const { id } = await adminOrder(db, params.id);
      await answerRequest(db, id, body, adminId(res));
      res.json({ order: await adminOrder(db, id) });
    }),
  );
  router.post(
    "/orders/:id/refund",
    endpoint({ params: idParams }, async ({ params }, _req, res) => {
      const { id } = await adminOrder(db, params.id);
      if (!(await sendRefunds(services, id, adminId(res)))) throw new ApiError(502, "refund_failed", "The refund did not go through. Trying again is safe: it is never sent twice.");
      res.json({ order: await adminOrder(db, id) });
    }),
  );
  router.post(
    "/orders/:id/messages/:messageId/send",
    endpoint({ params: idParams.extend({ messageId: idParams.shape.id }) }, async ({ params: { id, messageId } }, _req, res) => {
      await resend(db, services, id, messageId);
      res.json({ order: await adminOrder(db, id) });
    }),
  );
  router.get(
    "/orders/:id/invoice.pdf",
    endpoint({ params: idParams }, async ({ params }, _req, res) => {
      const { id } = await adminOrder(db, params.id);
      const { pdf, fileName } = await invoicePdf(db, id);
      res.type("application/pdf").attachment(fileName).send(pdf);
    }),
  );
  router.get("/settings", endpoint({}, async (_input, _req, res) => void res.json({ settings: await readSettings(db) })));
  router.put("/settings", endpoint({ body: z.object(settingsShape) }, async ({ body }, _req, res) => void res.json({ settings: await saveSettings(db, body) })));
  return router;
}
