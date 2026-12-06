import type { ICreatePurchase } from "../models/purchase.model";
import { DomainError } from "../errors/domain.error";
import { PurchaseRepository } from "../repositories/purchase.repository";

/**
 * Servicio encargado de gestionar la lógica de negocio relacionada con las compras.
 */
export class PurchaseService {
    /**
     * Inicializa una nueva instancia del servicio de compras.
     * @param purchaseRepository - Repositorio utilizado para las operaciones de persistencia de compras.
     */
    constructor(private purchaseRepository: PurchaseRepository) {}

    /**
     * Valida los datos de entrada y registra una nueva compra en el sistema.
     * @param data - Objeto con los datos necesarios para crear la compra.
     * @returns Promesa que se resuelve con la compra creada y persistida.
     */
    async createPurchase(data: ICreatePurchase): Promise<ICreatePurchase> {

        // Validar los datos de la compra.
        if (data.quantity <= 0) {
            throw new DomainError("La cantidad debe ser positiva");
        }

        if (data.totalAmount < 0) {
            throw new DomainError("El importe no puede ser negativo");
        }

        // Ejecutar la operación de persistencia.
        return await this.purchaseRepository.createPurchase(data);
    }
}