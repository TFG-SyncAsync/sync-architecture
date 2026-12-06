import { afterEach, describe, expect, test } from "bun:test";
import app from "../../src/app";
import { cleanup, createFixtures, getAvailableTickets } from "../helpers/db";

const BASE = "";

function post(path: string, body: unknown) {
    return app.request(`${BASE}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });
}

describe("flujo completo por HTTP", () => {

    afterEach(async () => {
        await cleanup();
    });

    test("comprar y reembolsar un ticket", async () => {
        const { userId, eventId } = await createFixtures({ capacity: 10 });

        // Compra
        const purchaseRes = await post("/purchases", {
            userId, eventId, quantity: 2, totalAmount: 100
        });
        expect(purchaseRes.status).toBe(201);

        const purchase: any = await purchaseRes.json();
        expect(purchase.status).toBe("CONFIRMED");
        expect(purchase.tickets).toHaveLength(2);
        expect(await getAvailableTickets(eventId)).toBe(8);

        // Reembolso parcial
        const ticketId = purchase.tickets[0].ticketId;
        const refundRes = await post("/refunds", {
            purchaseId: purchase.purchaseId,
            amount: 50,
            details: [{ ticketId, refundedAmount: 50 }]
        });
        expect(refundRes.status).toBe(201);

        const refund: any = await refundRes.json();
        expect(refund.status).toBe("APPROVED");
        expect(Number(refund.amount)).toBe(50);
        expect(await getAvailableTickets(eventId)).toBe(9);

        // Mismo ticket otra vez: 409
        const again = await post("/refunds", {
            purchaseId: purchase.purchaseId,
            amount: 50,
            details: [{ ticketId, refundedAmount: 50 }]
        });
        expect(again.status).toBe(409);
        expect(await getAvailableTickets(eventId)).toBe(9);
    });

    test("una compra sin entradas suficientes devuelve 409", async () => {
        const { userId, eventId } = await createFixtures({ capacity: 1 });

        const res = await post("/purchases", {
            userId, eventId, quantity: 2, totalAmount: 100
        });

        expect(res.status).toBe(409);
        expect(await getAvailableTickets(eventId)).toBe(1);
    });

    test("un reembolso de una compra inexistente devuelve 404", async () => {
        const res = await post("/refunds", {
            purchaseId: 999999999,
            amount: 10,
            details: [{ ticketId: 1, refundedAmount: 10 }]
        });

        expect(res.status).toBe(404);
    });

    test("una validación de negocio del servicio devuelve 400", async () => {
        const res = await post("/refunds", {
            purchaseId: 1,
            amount: 100,
            details: [{ ticketId: 1, refundedAmount: 50 }] // la suma no cuadra
        });

        expect(res.status).toBe(400);
    });
});