import type { ICreatePurchase, IPurchase } from "../models/purchase.model";
import { DomainError } from "../errors/domain.error";
import { randomUUID } from "node:crypto";
import { sql } from "../db/connection";

/**
 * Repositorio encargado de gestionar la persistencia y consulta de compras.
 */
export class PurchaseRepository {
    /**
     * Inserta una nueva compra en la base de datos.
     *
     * @param data - Datos necesarios para registrar la compra.
     * @param tx - Transacción SQL en la que se ejecutará la consulta.
     * @returns La compra creada.
     */
    async insertPurchase(data: ICreatePurchase, tx: any): Promise<IPurchase> {
        const [purchase] = await tx`
            INSERT INTO purchases (
                user_id,
                event_id,
                quantity,
                total_amount,
                status
            )
            VALUES (
                ${data.userId},
                ${data.eventId},
                ${data.quantity},
                ${data.totalAmount},
                'CONFIRMED'
            )
            RETURNING 
                purchase_id AS "purchaseId",
                user_id AS "userId",
                event_id AS "eventId",
                quantity,
                purchase_date AS "purchaseDate",
                total_amount AS "totalAmount",
                status
        `;
        return purchase;
    }

    /**
     * Genera e inserta los tickets asociados a una compra.
     * Cada ticket recibe un código identificador único y comienza con estado VALID.
     *
     * @param purchaseId - Identificador de la compra a la que pertenecen los tickets.
     * @param quantity - Número de tickets que se deben generar.
     * @param tx - Transacción SQL en la que se ejecutará la consulta.
     * @returns Los tickets creados.
     */
    async insertTickets(purchaseId: number, quantity: number, tx: any) {
        const tickets = Array.from({ length: quantity }, () => ({
            purchase_id: purchaseId,
            ticket_code: randomUUID(),
            status: "VALID"
        }));

        return await tx`
            INSERT INTO tickets ${tx(tickets)}
            RETURNING 
                purchase_id AS "purchaseId",
                ticket_id AS "ticketId",
                ticket_code AS "ticketCode"
        `;
    }

    /**
     * Registra una compra junto con sus tickets asociados.
     * Todas las operaciones se ejecutan dentro de una misma transacción
     * para garantizar que se completen conjuntamente.
     *
     * @param data - Datos necesarios para registrar la compra.
     * @returns La compra creada junto con sus tickets asociados.
     */
    async createPurchase(data: ICreatePurchase) {
        return await sql.begin(async (tx) => {

            // Actualizar la disponibilidad de entradas del evento.
            const [event] = await tx`
                UPDATE events
                SET available_tickets = available_tickets - ${data.quantity}
                WHERE event_id = ${data.eventId}
                AND available_tickets >= ${data.quantity}
                RETURNING event_id AS eventId
            `;

            if (!event) {
                throw new DomainError("Evento inexistente o entradas insuficientes", 409);
            }
            
            // Insertar el registro de la compra.
            const purchase = await this.insertPurchase(data, tx);

            // Generar e insertar los tickets correspondientes a la compra.
            const tickets = await this.insertTickets(
                purchase.purchaseId,
                data.quantity,
                tx
            );

            // Devolver la compra junto con los tickets generados.
            return {
                ...purchase,
                tickets
            };
        });
    }
}
