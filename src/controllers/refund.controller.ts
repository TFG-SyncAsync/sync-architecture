import { RefundService } from "../services/refund.service";
import { handleError } from "../errors/handle.error";
import type { Context } from "hono";
import { RefundRepository } from "../repositories/refund.repository";

const refundRepository = new RefundRepository();
const refundService = new RefundService(refundRepository);

/**
 * 
 * @param c 
 * @returns 
 */
export const createRefund = async (c: Context) => {

  try {
    const { purchaseId, amount, details } = await c.req.json();

    if (!Number.isInteger(purchaseId)) {
      return c.json({ error: "purchaseId debe ser un entero" }, 400);
    }
    if (typeof amount !== "number") {
      return c.json({ error: "amount debe ser un número" }, 400);
    }
    if (!Array.isArray(details)) {
      return c.json({ error: "details debe ser un array" }, 400);
    }

    const refund = await refundService.createRefund({ purchaseId, amount }, details);

    return c.json(refund, 201);
  } catch (error) {
    return handleError(c, error);
  }
};