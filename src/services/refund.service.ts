import type { ICreateRefund, ICreateRefundDetail, IRefund } from "../models/refund.model";
import { DomainError } from "../errors/domain.error";
import { RefundRepository } from "../repositories/refund.repository";

/**
 * Servicio con la lógica de negocio de los reembolsos.
 *
 * Se encarga de validar los datos recibidos antes de delegar en el
 * repositorio la persistencia en base de datos. Todas las validaciones
 * lanzan un DomainError con un mensaje descriptivo si los datos no son correctos.
 */
export class RefundService {

    // Repositorio que accede a la base de datos para guardar los reembolsos

    constructor(private refundRepository: RefundRepository) {}

    /**
     * Crea un reembolso con sus tickets asociados.
     * Ejecuta las validaciones en orden (detalles, identificadores e importes)
     * y, si todas pasan, guarda el reembolso a través del repositorio.
     *
     * @param data - Datos generales del reembolso (incluido el importe total).
     * @param details - Tickets que se reembolsan, cada uno con su importe.
     * @returns El reembolso creado.
     * @throws DomainError si alguna validación falla.
     */
    async createRefund(data: ICreateRefund, details: ICreateRefundDetail[]): Promise<IRefund> {
        // Si alguna validación falla, se lanza un DomainError y no se llega a guardar nada
        this.validateDetails(details);
        this.validateTicketIds(details);
        this.validateRefundAmounts(data, details);
        return await this.refundRepository.createRefund(data, details);
    }

    /**
     * Comprueba que se haya indicado al menos un ticket a reembolsar.
     *
     * @param details - Lista de tickets que se quieren reembolsar.
     * @throws DomainError si la lista no existe o está vacía.
     */
    private validateDetails(details: ICreateRefundDetail[]): void {
        // Cubre tanto el caso de que no llegue la lista como el de una lista vacía
        if (!details || details.length === 0) {
            throw new DomainError("Debe indicar al menos un ticket para reembolsar");
        }
    }

    /**
     * Comprueba que los identificadores de los tickets sean válidos y no se repitan.
     *
     * @param details - Lista de tickets que se quieren reembolsar.
     * @throws DomainError si hay tickets duplicados o algún identificador no es un
     *         número entero positivo.
     */
    private validateTicketIds(details: ICreateRefundDetail[]): void {
        const ticketIds = details.map(detail => detail.ticketId);

        // Un Set elimina los repetidos: si su tamaño es menor que el de la lista,
        // hay al menos un ticket duplicado
        const uniqueTicketIds = new Set(ticketIds);

        if (uniqueTicketIds.size !== ticketIds.length) {
            throw new DomainError("No se pueden incluir tickets duplicados");
        }

        // Cada identificador debe ser un número entero positivo
        for (const ticketId of ticketIds) {
            if (!Number.isInteger(ticketId) || ticketId <= 0) {
                throw new DomainError("El identificador del ticket no es válido");
            }
        }
    }

    /**
     * Comprueba los importes del reembolso: el total y el de cada ticket deben
     * ser números positivos, y la suma de los tickets debe coincidir con el total.
     *
     * @param data - Datos generales del reembolso (incluido el importe total).
     * @param details - Tickets que se reembolsan, cada uno con su importe.
     * @throws DomainError si algún importe no es válido o la suma de los importes de
     *         los tickets no coincide con el importe total.
     */
    private validateRefundAmounts(data: ICreateRefund, details: ICreateRefundDetail[]): void {
        // Number.isFinite descarta NaN e Infinity además de valores no numéricos
        if (!Number.isFinite(data.amount) || data.amount <= 0) {
            throw new DomainError("El importe del reembolso debe ser mayor que cero");
        }

        // Cada ticket debe tener un importe positivo
        for (const detail of details) {
            if (!Number.isFinite(detail.refundedAmount) || detail.refundedAmount <= 0) {
                throw new DomainError("El importe de cada ticket debe ser mayor que cero");
            }
        }

        // Suma de los importes reembolsados de todos los tickets
        const totalRefunded = details.reduce(
            (total, detail) => total + detail.refundedAmount,
            0
        );

        // Se compara en céntimos (multiplicando por 100 y redondeando) para evitar
        // errores de precisión de los decimales en coma flotante (p. ej. 0.1 + 0.2 !== 0.3)
        if (Math.round(totalRefunded * 100) !== Math.round(data.amount * 100)) {
            throw new DomainError("El importe total no coincide con los importes de los tickets");
        }
    }
}