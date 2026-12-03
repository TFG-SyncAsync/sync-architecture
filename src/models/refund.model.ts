type RefundStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

interface ICreateRefund {
  purchase_id: number;
  amount: number;
  requested_at: Date;
  resolved_at: Date | null;
  status?: RefundStatus;
}

