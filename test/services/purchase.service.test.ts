import { describe, expect, mock, test } from "bun:test";
import { DomainError } from "../../src/errors/domain.error";
import type { ICreatePurchase } from "../../src/models/purchase.model";
import type { PurchaseRepository } from "../../src/repositories/purchase.repository";
import { PurchaseService } from "../../src/services/purchase.service";

describe("PurchaseService", () => {

    const validData: ICreatePurchase = {
        userId: 1,
        eventId: 1,
        quantity: 2,
        totalAmount: 100
    };

    const fakePurchase = { purchaseId: 10, ...validData, status: "CONFIRMED", tickets: [] };

    /** Crea el servicio con un repositorio falso y devuelve también el mock. */
    function setup() {
        const createPurchase = mock(async (_data: ICreatePurchase) => fakePurchase);
        const repository = { createPurchase } as unknown as PurchaseRepository;
        return { service: new PurchaseService(repository), createPurchase };
    }

    test("delega en el repositorio con los mismos datos y devuelve su resultado", async () => {
        const { service, createPurchase } = setup();

        const result: ICreatePurchase = await service.createPurchase(validData);

        expect(result).toBe(fakePurchase);
        expect(createPurchase).toHaveBeenCalledTimes(1);
        expect(createPurchase).toHaveBeenCalledWith(validData);
    });

    test("acepta un importe igual a cero", async () => {
        const { service, createPurchase } = setup();

        await service.createPurchase({ ...validData, totalAmount: 0 });

        expect(createPurchase).toHaveBeenCalledTimes(1);
    });

    test.each([0, -1, -100])("rechaza cantidad %p con DomainError 400", async (quantity) => {
        const { service, createPurchase } = setup();

        const result = service.createPurchase({ ...validData, quantity });

        expect(result).rejects.toBeInstanceOf(DomainError);
        expect(result).rejects.toMatchObject({
            status: 400,
            message: "La cantidad debe ser positiva"
        });
        expect(createPurchase).not.toHaveBeenCalled();
    });

    test("rechaza un importe negativo con DomainError 400", async () => {
        const { service, createPurchase } = setup();

        const result = service.createPurchase({ ...validData, totalAmount: -0.01 });

        expect(result).rejects.toBeInstanceOf(DomainError);
        expect(result).rejects.toMatchObject({
            status: 400,
            message: "El importe no puede ser negativo"
        });
        expect(createPurchase).not.toHaveBeenCalled();
    });

    test("propaga los errores del repositorio sin modificarlos", async () => {
        const error = new DomainError("Evento inexistente o entradas insuficientes", 409);
        const repository = {
            createPurchase: mock(async () => { throw error; })
        } as unknown as PurchaseRepository;
        const service = new PurchaseService(repository);

        expect(service.createPurchase(validData)).rejects.toBe(error);
    });
});