import { sql } from "./db/connection";
import { parse } from "csv-parse/sync";

// Rutas de los CSV
const USERS_CSV = `${import.meta.dir}/../data/users.csv`;
const EVENTS_CSV = `${import.meta.dir}/../data/events.csv`;

// Tipos
type Row = Record<string, string>;

// Utilidades
function clean(v?: string) {
    const t = v?.trim();
    return t ? t : null;
}

// Lectura de CSV
const usersRaw: Row[] = parse(
    await Bun.file(USERS_CSV).text(),
    {
        columns: true,
        skip_empty_lines: true,
        bom: true,
        trim: true
    }
);

const eventsRaw: Row[] = parse(
    await Bun.file(EVENTS_CSV).text(),
    {
        columns: true,
        skip_empty_lines: true,
        bom: true,
        trim: true
    }
);

// Transformación de usuarios
const users = usersRaw
    .filter(r => clean(r.name) !== null && clean(r.email) !== null)
    .map(r => ({
        name: clean(r.name)!,
        email: clean(r.email)!
    }));

// Transformación de eventos
const events = eventsRaw
    .map(r => {
        const name = clean(r.name);
        const date = clean(r.event_date);
        const location = clean(r.location);
        const capacityRaw = clean(r.capacity);

        if (!name || !date || !capacityRaw) {
            return null;
        }

        if (Number.isNaN(Date.parse(date))) {
            throw new Error(`Fecha no válida en el evento: ${name}`);
        }

        const capacity = Number(capacityRaw);

        if (!Number.isInteger(capacity) || capacity < 0) {
            throw new Error(`Capacidad no válida en el evento: ${name}`);
        }

        return {
            name,
            event_date: new Date(date),
            location,
            capacity,
            available_tickets: capacity
        };
    })
    .filter(event => event !== null);

// Información de lectura
console.log(
    `Usuarios: ${usersRaw.length} leídos, ${users.length} válidos\n` +
    `Eventos: ${eventsRaw.length} leídos, ${events.length} válidos`
);

// Ingesta de datos
try {
    await sql.begin(async tx => {

        // Protección frente a duplicados
        const usersResult = await tx`
            SELECT COUNT(*)::int AS "usersCount"
            FROM users
        `;
        const usersCount = usersResult[0]?.usersCount ?? 0;

        const eventsResult = await tx`
            SELECT COUNT(*)::int AS "eventsCount"
            FROM events
        `;
        const eventsCount = eventsResult[0]?.eventsCount ?? 0;

        if (usersCount > 0 || eventsCount > 0) {

            if (Bun.env.RESET !== "1") {
                throw new Error(
                    `Ya existen datos: ${usersCount} usuarios y ` +
                    `${eventsCount} eventos. Utiliza RESET=1 para recargar.`
                );
            }

            await tx`
                TRUNCATE TABLE
                    refund_details,
                    refunds,
                    tickets,
                    purchases,
                    events,
                    users
                RESTART IDENTITY CASCADE
            `;

            console.log("Tablas vaciadas (RESET=1)");
        }

        // Inserción de usuarios
        if (users.length > 0) {
            await tx`INSERT INTO users ${tx(users)}`;
        }

        // Inserción de eventos
        if (events.length > 0) {
            await tx`INSERT INTO events ${tx(events)}`;
        }

        console.log(
            `Usuarios insertados: ${users.length}\n` +
            `Eventos insertados: ${events.length}`
        );
    });

} finally {
    await sql.close();
}

console.log("Ingesta completada");
