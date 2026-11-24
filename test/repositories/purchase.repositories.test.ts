import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { sql } from "../../src/db/connection";
import { PurchaseRepository } from "../../src/repositories/purchase.repository";

describe("PurchaseRepository", () => {

    const repository = new PurchaseRepository();

    let userId: number;
    let eventId: number;

    let testCounter = 0;

    /**
     * Crea los datos necesarios para ejecutar cada prueba.
     */
    beforeEach(async () => {

        testCounter++;

        const [user] = await sql`
            INSERT INTO users (name, email)
            VALUES (
                'Test User',
                ${`test-${testCounter}@example.com`}
            )
            RETURNING user_id
        `;

        userId = user!.user_id;

        const [event] = await sql`
            INSERT INTO events (
                name,
                event_date,
                capacity,
                available_tickets
            )
            VALUES (
                'Test Event',
                ${new Date(Date.now() + 86400000)},
                100,
                100
            )
            RETURNING event_id
        `;

        eventId = event!.event_id;
    });

    /**
     * Elimina los datos creados durante cada prueba.
     */
    afterEach(async () => {

        await sql`
            DELETE FROM tickets
            WHERE purchase_id IN (
                SELECT purchase_id
                FROM purchases
                WHERE user_id = ${userId}
            )
        `;

        await sql`
            DELETE FROM purchases
            WHERE user_id = ${userId}
        `;

        await sql`
            DELETE FROM events
            WHERE event_id = ${eventId}
        `;

        await sql`
            DELETE FROM users
            WHERE user_id = ${userId}
        `;
    });

    /**
     * Cierra la conexión con PostgreSQL al finalizar los tests.
     */
    afterAll(async () => {
        await sql.end();
    });

    test("Deberia crear una compra con sus tickets", async () => {

        const purchase = await repository.createPurchase({
            userId,
            eventId,
            quantity: 3,
            totalAmount: 150
        });

        // Comprobar la compra devuelta.
        expect(purchase).toBeDefined();
        expect(purchase.purchase_id).toBeDefined();
        expect(purchase.user_id).toBe(userId);
        expect(purchase.event_id).toBe(eventId);
        expect(purchase.quantity).toBe(3);
        expect(Number(purchase.total_amount)).toBe(150);
        expect(purchase.status).toBe("CONFIRMED");

        // Comprobar los tickets devueltos.
        expect(purchase.tickets).toHaveLength(3);

        for (const ticket of purchase.tickets) {
            expect(ticket.ticket_id).toBeDefined();
            expect(ticket.purchase_id).toBe(purchase.purchase_id);
            expect(ticket.ticket_code).toBeDefined();
            expect(ticket.status).toBe("VALID");
        }

        // Comprobar que la compra realmente existe en la base de datos.
        const purchases = await sql`
            SELECT *
            FROM purchases
            WHERE purchase_id = ${purchase.purchase_id}
        `;

        expect(purchases).toHaveLength(1);

        // Comprobar que los tickets realmente existen en la base de datos.
        const tickets = await sql`
            SELECT *
            FROM tickets
            WHERE purchase_id = ${purchase.purchase_id}
        `;

        expect(tickets).toHaveLength(3);

        // Comprobar que los códigos de los tickets son únicos.
        const ticketCodes = tickets.map(ticket => ticket.ticket_code);

        expect(new Set(ticketCodes).size).toBe(3);
    });

    test("Deberia actualizarse la disponibilidad de un evento tras una compra", async () => {

        await repository.createPurchase({
            userId,
            eventId,
            quantity: 3,
            totalAmount: 150
        });

        const [event] = await sql`
            SELECT capacity, available_tickets
            FROM events
            WHERE event_id = ${eventId}
        `;

        expect(event).toBeDefined();
        expect(event!.capacity).toBe(100);
        expect(event!.available_tickets).toBe(97);
    });

    test("Debería cancelarse una operación tras insertar una cantidad de tickets superior a la permitida", async () => {

        await sql`
            UPDATE events
            SET available_tickets = 2
            WHERE event_id = ${eventId}
        `;

        expect(
            repository.createPurchase({
                userId,
                eventId,
                quantity: 3,
                totalAmount: 150
            })
        ).rejects.toThrow();

        // La disponibilidad debe conservar su valor original.
        const [event] = await sql`
            SELECT available_tickets
            FROM events
            WHERE event_id = ${eventId}
        `;

        expect(event!.available_tickets).toBe(2);

        // No debe haberse registrado ninguna compra.
        const purchases = await sql`
            SELECT *
            FROM purchases
            WHERE user_id = ${userId}
        `;

        expect(purchases).toHaveLength(0);

        // Tampoco deben haberse generado tickets.
        const tickets = await sql`
            SELECT t.*
            FROM tickets t
            INNER JOIN purchases p
                ON t.purchase_id = p.purchase_id
            WHERE p.user_id = ${userId}
        `;

        expect(tickets).toHaveLength(0);
    });

    test("Comprueba que la transacción revierte los cambios cuando falla la inserción de la compra", async () => {

        expect(
            repository.createPurchase({
                userId: -1,
                eventId,
                quantity: 3,
                totalAmount: 150
            })
        ).rejects.toThrow();

        // La disponibilidad debe permanecer intacta.
        const [event] = await sql`
            SELECT available_tickets
            FROM events
            WHERE event_id = ${eventId}
        `;

        expect(event!.available_tickets).toBe(100);

        // No debe existir ninguna compra.
        const purchases = await sql`
            SELECT *
            FROM purchases
            WHERE event_id = ${eventId}
        `;

        expect(purchases).toHaveLength(0);

        // No deben existir tickets asociados.
        const tickets = await sql`
            SELECT *
            FROM tickets
        `;

        expect(tickets).toHaveLength(0);
    });

});