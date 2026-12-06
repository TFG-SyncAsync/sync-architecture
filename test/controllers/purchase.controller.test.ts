import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { Hono } from "hono";
import { createPurchase } from "../../src/controllers/purchase.controller";
import { DomainError } from "../../src/errors/domain.error";
import { PurchaseService } from "../../src/services/purchase.service";

describe("purchase.controller · createPurchase", () => {

    const app = new Hono();
    app.post("/purchases", createPurchase);

    const validBody = { userId: 1, eventId: 2, quantity: 3, totalAmount: 150 };
    const fakePurchase = { purchaseId: 10, ...validBody, status: "CONFIRMED", tickets: [] };

    /** Sustituye PurchaseService.createPurchase y devuelve el espía. */
    function mockService(impl?: () => Promise<unknown>) {
        return spyOn(PurchaseService.prototype, "createPurchase")
            .mockImplementation((impl ?? (async () => fakePurchase)) as any);
    }

    function post(body: unknown) {
        return app.request("/purchases", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: typeof body === "string" ? body : JSON.stringify(body)
        });
    }

    beforeEach(() => {
        // handleError hace console.error en los 500: se silencia para no ensuciar la salida.
        spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        mock.restore();
    });

    test("responde 201 con la compra y delega en el servicio con los datos recibidos", async () => {
        const spy = mockService();

        const res = await post(validBody);

        expect(res.status).toBe(201);
        expect(await res.json()).toEqual(fakePurchase);
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith(validBody);
    });

    test("ignora campos adicionales del cuerpo", async () => {
        const spy = mockService();

        await post({ ...validBody, isAdmin: true });

        expect(spy).toHaveBeenCalledWith(validBody);
    });

    describe("validación de forma (400)", () => {
        test.each([
            ["userId como texto", { ...validBody, userId: "1" }],
            ["userId decimal", { ...validBody, userId: 1.5 }],
            ["userId ausente", { ...validBody, userId: undefined }],
            ["eventId como texto", { ...validBody, eventId: "2" }],
            ["eventId null", { ...validBody, eventId: null }],
            ["quantity decimal", { ...validBody, quantity: 1.5 }],
            ["quantity ausente", { ...validBody, quantity: undefined }],
        ])("rechaza %s", async (_name, body) => {
            const spy = mockService();

            const res = await post(body);

            expect(res.status).toBe(400);
            expect(await res.json()).toEqual({
                error: "userId, eventId y quantity deben ser enteros"
            });
            expect(spy).not.toHaveBeenCalled();
        });

        test.each([
            ["totalAmount como texto", { ...validBody, totalAmount: "150" }],
            ["totalAmount null", { ...validBody, totalAmount: null }],
            ["totalAmount ausente", { ...validBody, totalAmount: undefined }],
        ])("rechaza %s", async (_name, body) => {
            const spy = mockService();

            const res = await post(body);

            expect(res.status).toBe(400);
            expect(await res.json()).toEqual({ error: "totalAmount debe ser un número" });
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
        test("traduce un DomainError al código y mensaje del error", async () => {
            mockService(async () => {
                throw new DomainError("Evento inexistente o entradas insuficientes", 409);
            });

            const res = await post(validBody);

            expect(res.status).toBe(409);
            expect(await res.json()).toEqual({ error: "Evento inexistente o entradas insuficientes" });
        });

        test("un error de validación del servicio devuelve 400", async () => {
            mockService(async () => {
                throw new DomainError("La cantidad debe ser positiva", 400);
            });

            const res = await post({ ...validBody, quantity: 0 });

            expect(res.status).toBe(400);
            expect(await res.json()).toEqual({ error: "La cantidad debe ser positiva" });
        });

        test("un error inesperado devuelve 500 sin filtrar el mensaje interno", async () => {
            mockService(async () => {
                throw new Error("connection refused 10.0.0.5:5432");
            });

            const res = await post(validBody);

            expect(res.status).toBe(500);
            expect(await res.json()).toEqual({ error: "Error interno del servidor" });
        });
    });
});