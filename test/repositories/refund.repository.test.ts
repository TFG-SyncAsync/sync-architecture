import { afterEach, describe, expect, test } from "bun:test";
import { sql } from "../../src/db/connection";
import { DomainError } from "../../src/errors/domain.error";
import { PurchaseRepository } from "../../src/repositories/purchase.repository";
import { RefundRepository } from "../../src/repositories/refund.repository";
import { cleanup, createFixtures, getAvailableTickets } from "../helpers/db";

describe("RefundRepository", () => {

    const purchaseRepository = new PurchaseRepository();
    const refundRepository = new RefundRepository();

    afterEach(async () => {
        await cleanup();
    });

    /** Crea una compra de `quantity` tickets (50 € cada uno). */
    async function setupPurchase(quantity = 3, ctx?: { userId: number; eventId: number }) {
        const { userId, eventId } = ctx ?? await createFixtures({ capacity: 100 });
        const purchase = await purchaseRepository.createPurchase({
            userId, eventId, quantity, totalAmount: quantity * 50
        });
        const ticketIds: number[] = purchase.tickets.map((t: any) => t.ticketId);
        return { userId, eventId, purchase, ticketIds };
    }

    /** Reembolsa un único ticket de 50 €. */
    function refundOneTicket(purchaseId: number, ticketId: number) {
        return refundRepository.createRefund(
            { purchaseId, amount: 50 },
            [{ ticketId, refundedAmount: 50 }]
        );
    }

    async function getStatuses(purchaseId: number) {
        const [purchase] = await sql`SELECT status FROM purchases WHERE purchase_id = ${purchaseId}`;
        const tickets = await sql`SELECT ticket_id, status FROM tickets WHERE purchase_id = ${purchaseId}`;
        return { purchaseStatus: purchase!.status, tickets };
    }

    test("reembolso total: tickets y compra pasan a REFUNDED y se devuelve el aforo", async () => {
        const { eventId, purchase, ticketIds } = await setupPurchase(3);

        const refund = await refundRepository.createRefund(
            { purchaseId: purchase.purchaseId, amount: 150 },
            ticketIds.map(ticketId => ({ ticketId, refundedAmount: 50 }))
        );

        expect(refund.refundId).toBeDefined();
        expect(refund.purchaseId).toBe(purchase.purchaseId);
        expect(Number(refund.amount)).toBe(150);
        expect(refund.status).toBe("APPROVED");
        expect(refund.resolvedAt).not.toBeNull();

        const details = await sql`SELECT 1 FROM refund_details WHERE refund_id = ${refund.refundId}`;
        expect(details).toHaveLength(3);

        const { purchaseStatus, tickets } = await getStatuses(purchase.purchaseId);
        expect(purchaseStatus).toBe("REFUNDED");
        expect(tickets.every(t => t.status === "REFUNDED")).toBe(true);
        expect(await getAvailableTickets(eventId)).toBe(100);
    });

    test("reembolso parcial: la compra queda PARTIALLY_REFUNDED", async () => {
        const { eventId, purchase, ticketIds } = await setupPurchase(3);

        await refundOneTicket(purchase.purchaseId, ticketIds[0]!);

        const { purchaseStatus, tickets } = await getStatuses(purchase.purchaseId);
        expect(purchaseStatus).toBe("PARTIALLY_REFUNDED");
        expect(tickets.filter(t => t.status === "REFUNDED")).toHaveLength(1);
        expect(tickets.filter(t => t.status === "VALID")).toHaveLength(2);
        expect(await getAvailableTickets(eventId)).toBe(98);
    });

    test("dos reembolsos parciales que completan la compra la dejan en REFUNDED", async () => {
        const { eventId, purchase, ticketIds } = await setupPurchase(2);

        await refundOneTicket(purchase.purchaseId, ticketIds[0]!);
        expect((await getStatuses(purchase.purchaseId)).purchaseStatus).toBe("PARTIALLY_REFUNDED");

        await refundOneTicket(purchase.purchaseId, ticketIds[1]!);
        expect((await getStatuses(purchase.purchaseId)).purchaseStatus).toBe("REFUNDED");

        expect(await getAvailableTickets(eventId)).toBe(100);
    });

    test("rechaza reembolsar dos veces el mismo ticket", async () => {
        const { eventId, purchase, ticketIds } = await setupPurchase(3);

        await refundOneTicket(purchase.purchaseId, ticketIds[0]!);

        const result = refundOneTicket(purchase.purchaseId, ticketIds[0]!);
        await expect(result).rejects.toBeInstanceOf(DomainError);
        await expect(result).rejects.toMatchObject({ status: 409 });

        // Solo existe el primer reembolso y el aforo se devolvió una sola vez.
        const refunds = await sql`SELECT 1 FROM refunds WHERE purchase_id = ${purchase.purchaseId}`;
        expect(refunds).toHaveLength(1);
        expect(await getAvailableTickets(eventId)).toBe(98);
    });

    test("rechaza tickets de otra compra y revierte todo", async () => {
        const ctx = await createFixtures({ capacity: 100 });
        const a = await setupPurchase(2, ctx);
        const b = await setupPurchase(2, ctx);

        const result = refundRepository.createRefund(
            { purchaseId: a.purchase.purchaseId, amount: 100 },
            [
                { ticketId: a.ticketIds[0]!, refundedAmount: 50 },
                { ticketId: b.ticketIds[0]!, refundedAmount: 50 }
            ]
        );

        await expect(result).rejects.toBeInstanceOf(DomainError);
        await expect(result).rejects.toMatchObject({ status: 409 });

        // Rollback completo: ningún ticket cambia, no hay reembolso y el aforo no varía.
        const statusesA = await getStatuses(a.purchase.purchaseId);
        const statusesB = await getStatuses(b.purchase.purchaseId);
        expect(statusesA.tickets.every(t => t.status === "VALID")).toBe(true);
        expect(statusesB.tickets.every(t => t.status === "VALID")).toBe(true);

        const refunds = await sql`SELECT 1 FROM refunds WHERE purchase_id = ${a.purchase.purchaseId}`;
        expect(refunds).toHaveLength(0);
        expect(await getAvailableTickets(ctx.eventId)).toBe(96);
    });

    test("lanza DomainError 404 si la compra no existe", async () => {
        const result = refundRepository.createRefund(
            { purchaseId: -1, amount: 50 },
            [{ ticketId: 1, refundedAmount: 50 }]
        );

        await expect(result).rejects.toBeInstanceOf(DomainError);
        await expect(result).rejects.toMatchObject({ status: 404 });
    });

    test("no permite reembolsar un ticket ya reembolsado dentro de un reembolso con otros válidos", async () => {
        const { eventId, purchase, ticketIds } = await setupPurchase(3);

        await refundOneTicket(purchase.purchaseId, ticketIds[0]!);

        // Ticket 0 (ya reembolsado) + ticket 1 (válido): debe fallar entero.
        const result = refundRepository.createRefund(
            { purchaseId: purchase.purchaseId, amount: 100 },
            [
                { ticketId: ticketIds[0]!, refundedAmount: 50 },
                { ticketId: ticketIds[1]!, refundedAmount: 50 }
            ]
        );

        await expect(result).rejects.toMatchObject({ status: 409 });

        const { tickets } = await getStatuses(purchase.purchaseId);
        expect(tickets.filter(t => t.status === "VALID")).toHaveLength(2);
        expect(await getAvailableTickets(eventId)).toBe(98);
    });

    test("con reembolsos simultáneos del mismo ticket solo prospera uno", async () => {
        const { eventId, purchase, ticketIds } = await setupPurchase(3);

        const results = await Promise.allSettled([
            refundOneTicket(purchase.purchaseId, ticketIds[0]!),
            refundOneTicket(purchase.purchaseId, ticketIds[0]!),
            refundOneTicket(purchase.purchaseId, ticketIds[0]!)
        ]);

        expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
        expect(results.filter(r => r.status === "rejected")).toHaveLength(2);

        // 100 - 3 + 1
        expect(await getAvailableTickets(eventId)).toBe(98);
    });

    test("reembolsos parciales simultáneos de la misma compra dejan el estado final correcto", async () => {
        const { eventId, purchase, ticketIds } = await setupPurchase(2);

        // Cada petición reembolsa un ticket distinto a la vez.
        const results = await Promise.allSettled([
            refundOneTicket(purchase.purchaseId, ticketIds[0]!),
            refundOneTicket(purchase.purchaseId, ticketIds[1]!)
        ]);

        expect(results.every(r => r.status === "fulfilled")).toBe(true);

        // Gracias al FOR UPDATE, la compra debe quedar REFUNDED, no PARTIALLY_REFUNDED.
        expect((await getStatuses(purchase.purchaseId)).purchaseStatus).toBe("REFUNDED");
        expect(await getAvailableTickets(eventId)).toBe(100);
    });
});