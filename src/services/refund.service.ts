import type { ICreateRefund, ICreateRefundDetail, IRefund } from "../models/refund.model";

import { RefundRepository } from "../repositories/refund.repository";

export class RefundService {

    private refundRepository: RefundRepository;

    constructor() {
        this.refundRepository = new RefundRepository();
    }

    async createRefund(data: ICreateRefund, details: ICreateRefundDetail[]): Promise<IRefund> {
        this.validateDetails(details);
        this.validateTicketIds(details);
        this.validateRefundAmounts(data, details);
        return await this.refundRepository.createRefund(data, details);
    }

    private validateDetails(details: ICreateRefundDetail[]): void {
        if (!details || details.length === 0) {
            throw new Error("Debe indicar al menos un ticket para reembolsar");
        }
    }

    private validateTicketIds(details: ICreateRefundDetail[]): void {
        const ticketIds = details.map(detail => detail.ticketId);
        const uniqueTicketIds = new Set(ticketIds);

        if (uniqueTicketIds.size !== ticketIds.length) {
            throw new Error("No se pueden incluir tickets duplicados");
        }

        for (const ticketId of ticketIds) {
            if (!Number.isInteger(ticketId) || ticketId <= 0) {
                throw new Error("El identificador del ticket no es válido");
            }
        }
    }

    private validateRefundAmounts(data: ICreateRefund, details: ICreateRefundDetail[]): void {
        if (!Number.isFinite(data.amount) || data.amount <= 0) {
            throw new Error("El importe del reembolso debe ser mayor que cero");
        }

        for (const detail of details) {
            if (!Number.isFinite(detail.refundedAmount) || detail.refundedAmount <= 0) {
                throw new Error("El importe de cada ticket debe ser mayor que cero");
            }
        }

        const totalRefunded = details.reduce(
            (total, detail) => total + detail.refundedAmount,
            0
        );

        if (Math.round(totalRefunded * 100) !== Math.round(data.amount * 100)) {
            throw new Error("El importe total no coincide con los importes de los tickets");
        }
    }
}
