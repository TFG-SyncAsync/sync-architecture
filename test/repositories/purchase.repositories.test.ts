import { afterEach, describe, expect, test } from "bun:test";
import { sql } from "../../src/db/connection";
import { DomainError } from "../../src/errors/domain.error";
import { PurchaseRepository } from "../../src/repositories/purchase.repository";
import { cleanup, createFixtures, getAvailableTickets } from "../helpers/db";

describe("PurchaseRepository", () => {

    const repository = new PurchaseRepository();

    afterEach(async () => {
        await cleanup();
    });

    test("crea una compra con sus tickets", async () => {
        const { userId, eventId } = await createFixtures();

        const purchase = await repository.createPurchase({
            userId, eventId, quantity: 3, totalAmount: 150
        });

        // Compra devuelta
        expect(purchase.purchaseId).toBeDefined();
        expect(purchase.userId).toBe(userId);
        expect(purchase.eventId).toBe(eventId);
        expect(purchase.quantity).toBe(3);
        expect(Number(purchase.totalAmount)).toBe(150);
        expect(purchase.status).toBe("CONFIRMED");
        expect(purchase.tickets).toHaveLength(3);

        // Estado real en la base de datos
        const [dbPurchase] = await sql`
            SELECT status FROM purchases WHERE purchase_id = ${purchase.purchaseId}
        `;
        expect(dbPurchase!.status).toBe("CONFIRMED");

        const dbTickets = await sql`
            SELECT ticket_code, status FROM tickets WHERE purchase_id = ${purchase.purchaseId}
        `;
        expect(dbTickets).toHaveLength(3);
        expect(dbTickets.every(t => t.status === "VALID")).toBe(true);
        expect(new Set(dbTickets.map(t => t.ticket_code)).size).toBe(3);
    });

    test("descuenta las entradas compradas de la disponibilidad del evento", async () => {
        const { userId, eventId } = await createFixtures({ capacity: 100 });

        await repository.createPurchase({ userId, eventId, quantity: 3, totalAmount: 150 });

        expect(await getAvailableTickets(eventId)).toBe(97);
    });

    test("lanza DomainError 409 y no modifica nada si no hay entradas suficientes", async () => {
        const { userId, eventId } = await createFixtures({ capacity: 100, available: 2 });

        const result = repository.createPurchase({ userId, eventId, quantity: 3, totalAmount: 150 });

        await expect(result).rejects.toBeInstanceOf(DomainError);
        await expect(result).rejects.toMatchObject({ status: 409 });

        expect(await getAvailableTickets(eventId)).toBe(2);

        const purchases = await sql`SELECT 1 FROM purchases WHERE user_id = ${userId}`;
        expect(purchases).toHaveLength(0);
    });

    test("lanza DomainError 409 si el evento no existe", async () => {
        const { userId } = await createFixtures();

        const result = repository.createPurchase({
            userId, eventId: -1, quantity: 1, totalAmount: 50
        });

        await expect(result).rejects.toBeInstanceOf(DomainError);
        await expect(result).rejects.toMatchObject({ status: 409 });
    });

    test("revierte el descuento de entradas si falla la inserción de la compra", async () => {
        const { eventId } = await createFixtures({ capacity: 100 });

        // userId inexistente: el UPDATE del evento se ejecuta y el INSERT de la compra falla (FK).
        await expect(
            repository.createPurchase({ userId: -1, eventId, quantity: 3, totalAmount: 150 })
        ).rejects.toThrow();

        expect(await getAvailableTickets(eventId)).toBe(100);

        const purchases = await sql`SELECT 1 FROM purchases WHERE event_id = ${eventId}`;
        expect(purchases).toHaveLength(0);
    });

    test("no vende de más con compras simultáneas del mismo evento", async () => {
        const { userId, eventId } = await createFixtures({ capacity: 5 });

        // 10 compras de 1 entrada a la vez sobre un evento con 5 disponibles
        const results = await Promise.allSettled(
            Array.from({ length: 10 }, () =>
                repository.createPurchase({ userId, eventId, quantity: 1, totalAmount: 50 })
            )
        );

        const fulfilled = results.filter(r => r.status === "fulfilled");
        const rejected = results.filter(r => r.status === "rejected");

        expect(fulfilled).toHaveLength(5);
        expect(rejected).toHaveLength(5);
        expect(await getAvailableTickets(eventId)).toBe(0);

        const [{ count }] = await sql`
            SELECT COUNT(*)::int AS count FROM tickets t
            JOIN purchases p ON p.purchase_id = t.purchase_id
            WHERE p.event_id = ${eventId}
        `;
        expect(count).toBe(5);
    });
});