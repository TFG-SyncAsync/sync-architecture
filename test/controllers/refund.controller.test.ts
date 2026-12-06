import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { Hono } from "hono";
import { createRefund } from "../../src/controllers/refund.controller";
import { DomainError } from "../../src/errors/domain.error";
import { RefundService } from "../../src/services/refund.service";

describe("refund.controller · createRefund", () => {

    const app = new Hono();
    app.post("/refunds", createRefund);

    const details = [
        { ticketId: 1, refundedAmount: 50 },
        { ticketId: 2, refundedAmount: 50 }
    ];
    const validBody = { purchaseId: 1, amount: 100, details };
    const fakeRefund = { refundId: 5, purchaseId: 1, amount: 100, status: "APPROVED" };

    function mockService(impl?: () => Promise<unknown>) {
        return spyOn(RefundService.prototype, "createRefund")
            .mockImplementation((impl ?? (async () => fakeRefund)) as any);
    }

    function post(body: unknown) {
        return app.request("/refunds", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: typeof body === "string" ? body : JSON.stringify(body)
        });
    }

    beforeEach(() => {
        spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        mock.restore();
    });

    test("responde 201 con el reembolso y delega separando datos y detalles", async () => {
        const spy = mockService();

        const res = await post(validBody);

        expect(res.status).toBe(201);
        expect(await res.json()).toEqual(fakeRefund);
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith({ purchaseId: 1, amount: 100 }, details);
    });

    describe("validación de forma (400)", () => {
        test.each([
            ["purchaseId como texto", { ...validBody, purchaseId: "1" }, "purchaseId debe ser un entero"],
            ["purchaseId decimal", { ...validBody, purchaseId: 1.5 }, "purchaseId debe ser un entero"],
            ["purchaseId ausente", { ...validBody, purchaseId: undefined }, "purchaseId debe ser un entero"],
            ["amount como texto", { ...validBody, amount: "100" }, "amount debe ser un número"],
            ["amount null", { ...validBody, amount: null }, "amount debe ser un número"],
            ["amount ausente", { ...validBody, amount: undefined }, "amount debe ser un número"],
            ["details ausente", { ...validBody, details: undefined }, "details debe ser un array"],
            ["details como objeto", { ...validBody, details: { ticketId: 1 } }, "details debe ser un array"],
            ["details como texto", { ...validBody, details: "1,2" }, "details debe ser un array"],
        ])("rechaza %s", async (_name, body, message) => {
            const spy = mockService();

            const res = await post(body);

            expect(res.status).toBe(400);
            expect(await res.json()).toEqual({ error: message });
            expect(spy).not.toHaveBeenCalled();
        });

        test("rechaza un cuerpo que no es JSON válido con 400", async () => {
            const spy = mockService();

            const res = await post("{esto no es json");

            expect(res.status).toBe(400);
            expect(spy).not.toHaveBeenCalled();
        });

        test("rechaza un cuerpo JSON null con 400", async () => {
            const spy = mockService();

            const res = await post("null");

            expect(res.status).toBe(400);
            expect(spy).not.toHaveBeenCalled();
        });
    });

    describe("gestión de errores", () => {
        test.each([
            [400, "El importe total no coincide con los importes de los tickets"],
            [404, "La compra no existe"],
            [409, "Algún ticket no pertenece a la compra o ya fue reembolsado"],
        ])("traduce un DomainError %p al código y mensaje del error", async (status, message) => {
            mockService(async () => {
                throw new DomainError(message, status as 400 | 404 | 409);
            });

            const res = await post(validBody);

            expect(res.status).toBe(status);
            expect(await res.json()).toEqual({ error: message });
        });

        test("un error inesperado devuelve 500 sin filtrar el mensaje interno", async () => {
            mockService(async () => {
                throw new Error("deadlock detected");
            });

            const res = await post(validBody);

            expect(res.status).toBe(500);
            expect(await res.json()).toEqual({ error: "Error interno del servidor" });
        });
    });
});