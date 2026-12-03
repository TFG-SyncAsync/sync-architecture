type PurchaseStatus = 'CONFIRMED' | 'PARTIALLY_REFUNDED' | 'REFUNDED';

export interface ICreatePurchase {
    userId: number;
    eventId: number;
    quantity: number;
    totalAmount: number;
}

export interface IPurchase {
    purchaseId: number;
    userId: number;
    eventId: number;
    quantity: number;
    purchaseDate: Date;
    totalAmount: number;
    status: PurchaseStatus;
}