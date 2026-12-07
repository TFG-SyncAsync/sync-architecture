/**
 * Estados posibles de una compra.
 *
 * - CONFIRMED: La compra se ha confirmado.
 * - PARTIALLY_REFUNDED: La compra ha recibido un reembolso parcial.
 * - REFUNDED: La compra ha sido reembolsada completamente.
 */
type PurchaseStatus = 'CONFIRMED' | 'PARTIALLY_REFUNDED' | 'REFUNDED';

/**
 * Datos necesarios para crear una nueva compra.
 */
export interface ICreatePurchase {
    /** Identificador del usuario que realiza la compra. */
    userId: number;

    /** Identificador del evento para el que se compran las entradas. */
    eventId: number;

    /** Cantidad de entradas solicitadas. */
    quantity: number;

    /** Importe total de la compra. */
    totalAmount: number;
}

/**
 * Representa una compra registrada en el sistema.
 */
export interface IPurchase {
    /** Identificador único de la compra. */
    purchaseId: number;

    /** Identificador del usuario que realizó la compra. */
    userId: number;

    /** Identificador del evento asociado a la compra. */
    eventId: number;

    /** Cantidad de entradas adquiridas. */
    quantity: number;

    /** Fecha en la que se realizó la compra. */
    purchaseDate: Date;

    /** Importe total de la compra. */
    totalAmount: number;

    /** Estado actual de la compra. */
    status: PurchaseStatus;
}
