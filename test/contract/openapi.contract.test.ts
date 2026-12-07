import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import Ajv from "ajv";
import addFormats from "ajv-formats";
import { parse } from "yaml";
import app from "../../src/app";
import { cleanup, createFixtures } from "../helpers/db";

/**
 * Comprueba que las respuestas REALES de la API cumplen los esquemas de docs/openapi.yaml.
 * Si cambias el código y olvidas actualizar la documentación (o al revés), estos tests fallan.
 */

let validate: (schemaName: string, body: unknown) => string | null;

beforeAll(async () => {
    const specPath = join(import.meta.dir, "../../");
    const spec = parse(await Bun.file("docs/api/openapi.yaml").text());

    // strict: false -> permite palabras propias de OpenAPI (example, nullable...)
    // validateSchema: false -> OpenAPI 3.0 no es exactamente JSON Schema draft-07
    const ajv = new Ajv({ strict: false, validateSchema: false, allErrors: true });
    addFormats(ajv);
    ajv.addSchema(spec, "spec");

    validate = (schemaName, body) => {
        const check = ajv.getSchema(`spec#/components/schemas/${schemaName}`);
        if (!check) throw new Error(`Esquema inexistente en la especificación: ${schemaName}`);
        return check(body) ? null : ajv.errorsText(check.errors);
    };
});

function post(path: string, body: unknown) {
    return app.request(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });
}

describe("contrato OpenAPI", () => {

    afterEach(async () => {
        await cleanup();
    });

    test("POST /purchases 201 cumple el esquema Purchase", async () => {
        const { userId, eventId } = await createFixtures({ capacity: 10 });

        const res = await post("/purchases", { userId, eventId, quantity: 2, totalAmount: 100 });

        expect(res.status).toBe(201);
        expect(validate("Purchase", await res.json())).toBeNull();
    });

    test("POST /purchases 409 cumple el esquema ErrorResponse", async () => {
        const { userId, eventId } = await createFixtures({ capacity: 1 });

        const res = await post("/purchases", { userId, eventId, quantity: 2, totalAmount: 100 });

        expect(res.status).toBe(409);
        expect(validate("ErrorResponse", await res.json())).toBeNull();
    });

    test("POST /purchases 400 cumple el esquema ErrorResponse", async () => {
        const res = await post("/purchases", { userId: "x" });

        expect(res.status).toBe(400);
        expect(validate("ErrorResponse", await res.json())).toBeNull();
    });

    test("POST /refunds 201 cumple el esquema Refund", async () => {
        const { userId, eventId } = await createFixtures({ capacity: 10 });
        const purchase: any = await (
            await post("/purchases", { userId, eventId, quantity: 2, totalAmount: 100 })
        ).json();

        const res = await post("/refunds", {
            purchaseId: purchase.purchaseId,
            amount: 50,
            details: [{ ticketId: purchase.tickets[0].ticketId, refundedAmount: 50 }]
        });

        expect(res.status).toBe(201);
        expect(validate("Refund", await res.json())).toBeNull();
    });

    test("POST /refunds 404 cumple el esquema ErrorResponse", async () => {
        const res = await post("/refunds", {
            purchaseId: 999999999,
            amount: 10,
            details: [{ ticketId: 1, refundedAmount: 10 }]
        });

        expect(res.status).toBe(404);
        expect(validate("ErrorResponse", await res.json())).toBeNull();
    });

    test("POST /refunds 409 (doble reembolso) cumple el esquema ErrorResponse", async () => {
        const { userId, eventId } = await createFixtures({ capacity: 10 });
        const purchase: any = await (
            await post("/purchases", { userId, eventId, quantity: 2, totalAmount: 100 })
        ).json();

        const body = {
            purchaseId: purchase.purchaseId,
            amount: 50,
            details: [{ ticketId: purchase.tickets[0].ticketId, refundedAmount: 50 }]
        };
        await post("/refunds", body);
        const res = await post("/refunds", body);

        expect(res.status).toBe(409);
        expect(validate("ErrorResponse", await res.json())).toBeNull();
    });

    test("POST /refunds 400 cumple el esquema ErrorResponse", async () => {
        const res = await post("/refunds", {
            purchaseId: 1,
            amount: 100,
            details: [{ ticketId: 1, refundedAmount: 50 }]
        });

        expect(res.status).toBe(400);
        expect(validate("ErrorResponse", await res.json())).toBeNull();
    });
});