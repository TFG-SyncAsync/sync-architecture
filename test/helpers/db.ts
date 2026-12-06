import { randomUUID } from "node:crypto";
import { sql } from "../../src/db/connection";

// Seguro de vida: nunca ejecutar los tests contra una base que no sea de test.
const dbPath = new URL(Bun.env.DATABASE_URL!).pathname;
if (!dbPath.endsWith("_test")) {
    throw new Error(`Los tests solo pueden ejecutarse contra una base *_test (actual: ${dbPath})`);
}

const userIds: number[] = [];
const eventIds: number[] = [];

/** Crea un usuario y un evento únicos para una prueba. */
export async function createFixtures(options: { capacity?: number; available?: number } = {}) {
    const capacity = options.capacity ?? 100;
    const available = options.available ?? capacity;

    const [user] = await sql`
        INSERT INTO users (name, email)
        VALUES ('Test User', ${`test-${randomUUID()}@example.com`})
        RETURNING user_id
    `;

    const [event] = await sql`
        INSERT INTO events (name, event_date, location, capacity, available_tickets)
        VALUES (
            'Test Event',
            ${new Date(Date.now() + 86400000)},
            'Test Location',
            ${capacity},
            ${available}
        )
        RETURNING event_id
    `;

    const userId = user!.user_id as number;
    const eventId = event!.event_id as number;
    userIds.push(userId);
    eventIds.push(eventId);

    return { userId, eventId };
}

/** Borra todo lo creado por createFixtures, respetando el orden de las claves foráneas. */
export async function cleanup() {
    if (userIds.length === 0) return;

    await sql`
        DELETE FROM refund_details
        WHERE refund_id IN (
            SELECT r.refund_id FROM refunds r
            JOIN purchases p ON p.purchase_id = r.purchase_id
            WHERE p.user_id IN ${sql(userIds)}
        )
    `;
    await sql`
        DELETE FROM refunds
        WHERE purchase_id IN (SELECT purchase_id FROM purchases WHERE user_id IN ${sql(userIds)})
    `;
    await sql`
        DELETE FROM tickets
        WHERE purchase_id IN (SELECT purchase_id FROM purchases WHERE user_id IN ${sql(userIds)})
    `;
    await sql`DELETE FROM purchases WHERE user_id IN ${sql(userIds)}`;
    await sql`DELETE FROM events WHERE event_id IN ${sql(eventIds)}`;
    await sql`DELETE FROM users WHERE user_id IN ${sql(userIds)}`;

    userIds.length = 0;
    eventIds.length = 0;
}

export async function getAvailableTickets(eventId: number): Promise<number> {
    const [event] = await sql`SELECT available_tickets FROM events WHERE event_id = ${eventId}`;
    return event!.available_tickets;
}