import { RefundService } from "../services/refund.service";
import { handleError } from "../errors/handle.error";
import type { Context } from "hono";
import { RefundRepository } from "../repositories/refund.repository";

const refundRepository = new RefundRepository();
const refundService = new RefundService(refundRepository);

/**
 * Crea un nuevo reembolso a partir de los datos recibidos en la petición HTTP.
 * Valida los datos de entrada, delega las reglas de negocio al servicio
 * y devuelve el reembolso creado.
 *
 * @param c - Contexto de Hono que contiene la petición y permite generar la respuesta.
 * @returns El reembolso creado (201), un error de validación (400) o un error gestionado por handleError.
 */
export const createRefund = async (c: Context) => {

  try {
    const body = await c.req.json().catch(() => null);

    if (body === null || typeof body !== "object") {
      return c.json({ error: "El cuerpo de la petición debe ser un JSON válido" }, 400);
    }
    
    const { purchaseId, amount, details } = body;

    if (!Number.isInteger(purchaseId)) {
      return c.json({ error: "purchaseId debe ser un entero" }, 400);
    }
    if (typeof amount !== "number" || !Number.isFinite(amount)) {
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