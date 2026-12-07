import { PurchaseService } from "../services/purchase.service";
import { PurchaseRepository } from "../repositories/purchase.repository";
import { handleError } from "../errors/handle.error";
import type { Context } from "hono";

const purchaseRepository = new PurchaseRepository();
const purchaseService = new PurchaseService(purchaseRepository);

/**
 * Crea una nueva compra a partir de los datos recibidos en la petición HTTP.
 * Valida los datos de entrada, delega la creación de la compra al servicio
 * y devuelve el resultado con el código HTTP correspondiente.
 *
 * @param c - Contexto de Hono que contiene la petición y permite generar la respuesta.
 * @returns La compra creada (201), un error de validación (400) o un error gestionado por handleError.
 */
export const createPurchase = async (c: Context) => {
  try {
    const body = await c.req.json().catch(() => null);

    if (body === null || typeof body !== "object") {
      return c.json({ error: "El cuerpo de la petición debe ser un JSON válido" }, 400);
    }

    const { userId, eventId, quantity, totalAmount } = body;

    if (!Number.isInteger(userId) || !Number.isInteger(eventId) || !Number.isInteger(quantity)) {
      return c.json({ error: "userId, eventId y quantity deben ser enteros" }, 400);
    }
    if (typeof totalAmount !== "number" || !Number.isFinite(totalAmount)) {
      return c.json({ error: "totalAmount debe ser un número" }, 400);
    }

    const purchase = await purchaseService.createPurchase({
      userId, eventId, quantity, totalAmount
    });

    return c.json(purchase, 201);
  } catch (error) {
      return handleError(c, error);
  }
};
