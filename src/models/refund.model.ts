type RefundStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ICreateRefund {
    purchaseId: number;
    amount: number;
}

export interface IRefund {
    refundId: number;
    purchaseId: number;
    amount: number;
    requestedAt: Date;
    resolvedAt: Date | null;
    status: RefundStatus;
}

export interface ICreateRefundDetail {
    ticketId: number;
    refundedAmount: number;
}