import type { ContentfulStatusCode } from "hono/utils/http-status";

/**
 * Representa un error de negocio esperado, como una validación incorrecta
 * o la falta de stock disponible.
 *
 * Permite distinguir estos errores de los fallos inesperados, como una caída
 * de la base de datos o un error de programación, para responder con códigos
 * HTTP 4xx o 5xx, respectivamente.
 */
export class DomainError extends Error {
    /**
     * Crea una instancia de un error de dominio.
     *
     * @param message - Mensaje descriptivo del error.
     * @param status - Código de estado HTTP asociado al error. Por defecto, 400 (Bad Request).
     */
    constructor(message: string, public readonly status: ContentfulStatusCode = 400) {
        super(message);
        this.name = "DomainError";
    }
}