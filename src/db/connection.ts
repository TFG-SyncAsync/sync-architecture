import postgres from "postgres";

const DATABASE_URL = Bun.env.DATABASE_URL;

if (!DATABASE_URL) {
    throw new Error("No se ha definido DATABASE_URL en el .env");
}

export const sql = postgres(Bun.env.DATABASE_URL!);