import type { Context } from "hono";
import { DomainError } from "./domain.error";

export function handleError(c: Context, error: unknown) {
    if (error instanceof DomainError) {
        return c.json({ error: error.message }, error.status);
    }
    console.error(error);
    return c.json({ error: "Error interno del servidor" }, 500);
}

