import { describe, expect, mock, test } from "bun:test";
import { DomainError } from "../../src/errors/domain.error";
import type { ICreateRefund, ICreateRefundDetail, IRefund } from "../../src/models/refund.model";
import type { RefundRepository } from "../../src/repositories/refund.repository";
import { RefundService } from "../../src/services/refund.service";

describe("RefundService", () => {

    const validData: ICreateRefund = { purchaseId: 1, amount: 100 };
    const validDetails: ICreateRefundDetail[] = [
        { ticketId: 1, refundedAmount: 50 },
        { ticketId: 2, refundedAmount: 50 }
    ];

    const fakeRefund: IRefund = {
        refundId: 1,
        purchaseId: 1,
        amount: 100,
        requestedAt: new Date(),
        resolvedAt: new Date(),
        status: "APPROVED"
    };

    function setup() {
        const createRefund = mock(
            async (_data: ICreateRefund, _details: ICreateRefundDetail[]) => fakeRefund
        );
        const repository = { createRefund } as unknown as RefundRepository;
        return { service: new RefundService(repository), createRefund };
    }

    /** Comprueba que la llamada falla con DomainError 400 y que no se llega a la BD. */
    async function expectRejected(
        data: ICreateRefund,
        details: ICreateRefundDetail[],
        message: string
    ) {
        const { service, createRefund } = setup();

        const result = service.createRefund(data, details);

        await expect(result).rejects.toBeInstanceOf(DomainError);
        await expect(result).rejects.toMatchObject({ status: 400, message });
        expect(createRefund).not.toHaveBeenCalled();
    }

    describe("caso válido", () => {
        test("delega en el repositorio y devuelve el reembolso", async () => {
            const { service, createRefund } = setup();

            const result = await service.createRefund(validData, validDetails);

            expect(result).toBe(fakeRefund);
            expect(createRefund).toHaveBeenCalledTimes(1);
            expect(createRefund).toHaveBeenCalledWith(validData, validDetails);
        });

        test("acepta decimales cuya suma en coma flotante no es exacta (0.1 + 0.2 = 0.3)", async () => {
            const { service, createRefund } = setup();

            await service.createRefund(
                { purchaseId: 1, amount: 0.3 },
                [
                    { ticketId: 1, refundedAmount: 0.1 },
                    { ticketId: 2, refundedAmount: 0.2 }
                ]
            );

            expect(createRefund).toHaveBeenCalledTimes(1);
        });

        test("propaga los errores del repositorio sin modificarlos", async () => {
            const error = new DomainError("Algún ticket no pertenece a la compra o ya fue reembolsado", 409);
            const repository = {
                createRefund: mock(async () => { throw error; })
            } as unknown as RefundRepository;
            const service = new RefundService(repository);

            await expect(service.createRefund(validData, validDetails)).rejects.toBe(error);
        });
    });

    describe("validación de detalles", () => {
        const message = "Debe indicar al menos un ticket para reembolsar";

        test("rechaza una lista vacía", async () => {
            await expectRejected(validData, [], message);
        });

        test("rechaza details undefined", async () => {
            await expectRejected(validData, undefined as unknown as ICreateRefundDetail[], message);
        });
    });

    describe("validación de identificadores de ticket", () => {
        test("rechaza tickets duplicados", async () => {
            await expectRejected(
                validData,
                [
                    { ticketId: 1, refundedAmount: 50 },
                    { ticketId: 1, refundedAmount: 50 }
                ],
                "No se pueden incluir tickets duplicados"
            );
        });

        test.each([0, -1, 1.5, NaN])("rechaza el identificador %p", async (ticketId) => {
            await expectRejected(
                { purchaseId: 1, amount: 50 },
                [{ ticketId, refundedAmount: 50 }],
                "El identificador del ticket no es válido"
            );
        });
    });

    describe("validación de importes", () => {
        test.each([0, -10, NaN, Infinity])("rechaza un importe total de %p", async (amount) => {
            await expectRejected(
                { purchaseId: 1, amount },
                validDetails,
                "El importe del reembolso debe ser mayor que cero"
            );
        });

        test.each([0, -10, NaN, Infinity])("rechaza un importe de ticket de %p", async (refundedAmount) => {
            await expectRejected(
                { purchaseId: 1, amount: 100 },
                [
                    { ticketId: 1, refundedAmount },
                    { ticketId: 2, refundedAmount: 50 }
                ],
                "El importe de cada ticket debe ser mayor que cero"
            );
        });

        test("rechaza si la suma de los tickets no coincide con el total", async () => {
            await expectRejected(
                { purchaseId: 1, amount: 100 },
                [
                    { ticketId: 1, refundedAmount: 50 },
                    { ticketId: 2, refundedAmount: 40 }
                ],
                "El importe total no coincide con los importes de los tickets"
            );
        });

        test("rechaza una diferencia de un céntimo", async () => {
            await expectRejected(
                { purchaseId: 1, amount: 100 },
                [
                    { ticketId: 1, refundedAmount: 50 },
                    { ticketId: 2, refundedAmount: 50.01 }
                ],
                "El importe total no coincide con los importes de los tickets"
            );
        });
    });
});