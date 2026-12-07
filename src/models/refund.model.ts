/**
 * Estados posibles de una solicitud de reembolso.
 *
 * - APPROVED: La solicitud ha sido aprobada.
 * - REJECTED: La solicitud ha sido rechazada.
 */
type RefundStatus = 'APPROVED' | 'REJECTED';

/**
 * Datos necesarios para crear una solicitud de reembolso.
 */
export interface ICreateRefund {
    /** Identificador de la compra asociada al reembolso. */
    purchaseId: number;

    /** Importe total solicitado para el reembolso. */
    amount: number;
}

/**
 * Representa una solicitud de reembolso registrada en el sistema.
 */
export interface IRefund {
    /** Identificador único del reembolso. */
    refundId: number;

    /** Identificador de la compra asociada al reembolso. */
    purchaseId: number;

    /** Importe solicitado para el reembolso. */
    amount: number;

    /** Fecha en la que se solicitó el reembolso. */
    requestedAt: Date;

    /** Fecha en la que se resolvió la solicitud, o null si sigue pendiente. */
    resolvedAt: Date | null;

    /** Estado actual de la solicitud de reembolso. */
    status: RefundStatus;
}

/**
 * Datos necesarios para registrar el detalle de un reembolso.
 */
export interface ICreateRefundDetail {
    /** Identificador de la entrada que se desea reembolsar. */
    ticketId: number;

    /** Importe correspondiente al reembolso de esa entrada. */
    refundedAmount: number;
}