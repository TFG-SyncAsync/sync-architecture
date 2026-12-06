import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import app from "../../src/app";
import { PurchaseService } from "../../src/services/purchase.service";
import { RefundService } from "../../src/services/refund.service";

const BASE = ""; // El prefijo si lo hubiera

function post(path: string, body: unknown) {
    return app.request(`${BASE}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });
}

describe("rutas", () => {

    beforeEach(() => {
        spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        mock.restore();
    });

    describe("POST /refunds", () => {
        const body = {
            purchaseId: 1,
            amount: 15,
            details: [{ ticketId: 1, refundedAmount: 15 }]
        };
        const fakeRefund = { refundId: 7, purchaseId: 1, amount: 15, status: "APPROVED" };

        test("está conectada al controller y responde 201 con el JSON esperado", async () => {
            const spy = spyOn(RefundService.prototype, "createRefund")
                .mockResolvedValue(fakeRefund as any);

            const res = await post("/refunds", body);

            expect(res.status).toBe(201);
            expect(res.headers.get("content-type")).toContain("application/json");
            expect(await res.json()).toEqual(fakeRefund);
            expect(spy).toHaveBeenCalledWith(
                { purchaseId: 1, amount: 15 },
                body.details
            );
        });

        test("responde 400 si falta purchaseId", async () => {
            const spy = spyOn(RefundService.prototype, "createRefund");

            const res = await post("/refunds", { ...body, purchaseId: undefined });

            expect(res.status).toBe(400);
            expect(spy).not.toHaveBeenCalled();
        });
    });

    describe("POST /purchases", () => {
        const body = { userId: 1, eventId: 1, quantity: 2, totalAmount: 100 };
        const fakePurchase = { purchaseId: 3, ...body, status: "CONFIRMED", tickets: [] };

        test("está conectada al controller y responde 201", async () => {
            spyOn(PurchaseService.prototype, "createPurchase")
                .mockResolvedValue(fakePurchase as any);

            const res = await post("/purchases", body);

            expect(res.status).toBe(201);
            expect(await res.json()).toEqual(fakePurchase);
        });
    });

    describe("rutas inexistentes", () => {
        test("una ruta desconocida devuelve 404", async () => {
            const res = await post("/no-existe", {});
            expect(res.status).toBe(404);
        });

        test.each(["GET", "PUT", "DELETE"])("%s sobre /refunds no está permitido", async (method) => {
            const res = await app.request(`${BASE}/refunds`, { method });
            expect(res.status).toBe(404); // Hono devuelve 404 si no hay handler para ese método
        });
    });
});