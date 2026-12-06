import type { ContentfulStatusCode } from "hono/utils/http-status";

/**
 * Error de negocio esperado (validaciones, stock insuficiente...).
 * Permite distinguirlo de los fallos inesperados (BD caída, bugs) para
 * responder 4xx o 5xx, algo clave para medir bien la tasa de errores.
 */
export class DomainError extends Error {
    constructor(message: string, public readonly status: ContentfulStatusCode = 400) {
        super(message);
        this.name = "DomainError";
    }
}