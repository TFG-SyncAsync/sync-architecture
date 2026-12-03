import type { ICreatePurchase } from "../models/purchase.model";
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
    async insertPurchase(data: ICreatePurchase, tx: any) {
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
            RETURNING *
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
            RETURNING *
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
                RETURNING event_id
            `;

            if (!event) {
                throw new Error("Evento inexistente o entradas insuficientes");
            }
            
            // Insertar el registro de la compra.
            const purchase = await this.insertPurchase(data, tx);

            // Generar e insertar los tickets correspondientes a la compra.
            const tickets = await this.insertTickets(
                purchase.purchase_id,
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
