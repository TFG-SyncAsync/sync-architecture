
import { SQL } from "bun";
import { parse } from "csv-parse/sync";

// Rutas de los CSV
const USERS_CSV = `${import.meta.dir}/../data/users.csv`;
const EVENTS_CSV = `${import.meta.dir}/../data/events.csv`;

// Conexión a PostgreSQL
const DATABASE_URL = Bun.env.DATABASE_URL;

if (!DATABASE_URL) {
    throw new Error("No se ha definido DATABASE_URL en el .env");
}

const sql = new SQL(DATABASE_URL);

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

// Transformación de datos

const users = usersRaw
    .filter(r => clean(r.name) !== null && clean(r.email) !== null)
    .map(r => ({
        name: clean(r.name)!,
        email: clean(r.email)!
    }));

const events = eventsRaw
    .filter(r => clean(r.name) !== null && clean(r.location) !== null)
    .map(r => {
        const date = clean(r.event_date);

        if (date !== null && Number.isNaN(Date.parse(date))) {
            throw new Error(`Fecha no válida en el evento: ${r.name}`);
        }

        return {
            name: clean(r.name)!,
            event_date: date === null ? null : new Date(date),
            location: clean(r.location)!
        };
    });

// Información de lectura

console.log(
    `Usuarios: ${usersRaw.length} leídos, ${users.length} válidos\n` +
    `Eventos: ${eventsRaw.length} leídos, ${events.length} válidos`
);

// Ingesta de datos

try {
    await sql.begin(async tx => {

        // Protección frente a duplicados

        const [{ usersCount }] = await tx`
            SELECT COUNT(*)::int AS "usersCount"
            FROM users
        `;

        const [{ eventsCount }] = await tx`
            SELECT COUNT(*)::int AS "eventsCount"
            FROM events
        `;

        if (usersCount > 0 || eventsCount > 0) {

            if (Bun.env.RESET !== "1") {
                throw new Error(
                    `Ya existen datos: ${usersCount} usuarios y ` +
                    `${eventsCount} eventos. Utiliza RESET=1 para recargar.`
                );
            }

            await tx`
                TRUNCATE TABLE tickets, purchases, events, users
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
