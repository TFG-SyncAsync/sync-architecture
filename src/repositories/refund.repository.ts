
import type {
    ICreateRefund,
    ICreateRefundDetail,
    IRefund
} from "../models/refund.model";
import { sql } from "../db/connection";

export class RefundRepository {

    async insertRefund(data: ICreateRefund, tx: any): Promise<IRefund> {
        const [refund] = await tx`
            INSERT INTO refunds (
                purchase_id,
                amount,
                status,
                resolved_at
            )
            VALUES (
                ${data.purchaseId},
                ${data.amount},
                'APPROVED',
                CURRENT_TIMESTAMP
            )
            RETURNING
                refund_id AS "refundId",
                purchase_id AS "purchaseId",
                requested_at AS "requestedAt",
                resolved_at AS "resolvedAt",
                amount,
                status
        `;
        return refund;
    }

    async insertRefundDetails(refundId: number, details: ICreateRefundDetail[], tx: any) {
        const refundDetails = details.map((detail) => ({
            refund_id: refundId,
            ticket_id: detail.ticketId,
            refunded_amount: detail.refundedAmount
        }));

        return await tx`
            INSERT INTO refund_details ${tx(refundDetails)}
            RETURNING
                refund_id AS "refundId",
                ticket_id AS "ticketId",
                refunded_amount AS "refundedAmount"
        `;
    }

    async createRefund(data: ICreateRefund, details: ICreateRefundDetail[]): Promise<IRefund> {
        return await sql.begin(async (tx) => {

            // Crear el reembolso
            const refund = await this.insertRefund(data, tx);

            // Insertar los tickets asociados al reembolso
            await this.insertRefundDetails(
                refund.refundId,
                details,
                tx
            );

            // Marcar los tickets como reembolsados
            const ticketIds = details.map((detail) => detail.ticketId);
            await tx`
                UPDATE tickets
                SET status = 'REFUNDED'
                WHERE ticket_id IN ${tx(ticketIds)}
            `;

            // Actualizar el estado de la compra
            await tx`
                UPDATE purchases
                SET status = CASE
                    WHEN NOT EXISTS (
                        SELECT 1
                        FROM tickets
                        WHERE purchase_id = ${data.purchaseId}
                          AND status = 'VALID'
                    )
                    THEN 'REFUNDED'
                    ELSE 'PARTIALLY_REFUNDED'
                END
                WHERE purchase_id = ${data.purchaseId}
            `;

            // Devolver las entradas al aforo disponible del evento
            await tx`
                UPDATE events
                SET available_tickets = available_tickets + ${details.length}
                WHERE event_id = (
                    SELECT event_id
                    FROM purchases
                    WHERE purchase_id = ${data.purchaseId}
                )
            `;
            return refund;
        });
    }
}
