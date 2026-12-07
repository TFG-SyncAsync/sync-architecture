import type { Context } from "hono";
import { DomainError } from "./domain.error";

/**
 * Gestiona los errores producidos durante el procesamiento de una petición HTTP.
 *
 * Si el error es una instancia de {@link DomainError}, devuelve una respuesta
 * JSON con su mensaje y código de estado HTTP correspondiente. Para cualquier
 * otro tipo de error, lo registra en la consola y devuelve una respuesta
 * genérica con estado HTTP 500.
 *
 * @param c - Contexto de Hono utilizado para construir la respuesta HTTP.
 * @param error - Error producido durante la ejecución de la petición.
 * @returns Respuesta HTTP en formato JSON con el mensaje de error y su código de estado.
 */
export function handleError(c: Context, error: unknown) {
    if (error instanceof DomainError) {
        return c.json({ error: error.message }, error.status);
    }
    console.error(error);
    return c.json({ error: "Error interno del servidor" }, 500);
}

