-- =====================================================
-- 1. USER (USUARIOS)
-- =====================================================

CREATE TABLE IF NOT EXISTS users (
    user_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE
);

-- =====================================================
-- 2. EVENT (EVENTOS)
-- =====================================================

CREATE TABLE IF NOT EXISTS events (
    event_id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    event_date TIMESTAMP NOT NULL,
    location VARCHAR(255) NOT NULL,
    capacity INTEGER NOT NULL,
    available_tickets INTEGER NOT NULL,
    CONSTRAINT chk_event_capacity
        CHECK (capacity >= 0),
    CONSTRAINT chk_event_available_tickets
        CHECK (
            available_tickets >= 0
            AND available_tickets <= capacity
        )
);

-- =====================================================
-- 3. PURCHASE (COMPRAS)
-- =====================================================

CREATE TABLE IF NOT EXISTS purchases (
    purchase_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    purchase_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    total_amount NUMERIC(10,2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED',

    CONSTRAINT fk_purchase_user FOREIGN KEY (user_id)
        REFERENCES users(user_id),

    CONSTRAINT fk_purchase_event FOREIGN KEY (event_id)
        REFERENCES events(event_id),

    CONSTRAINT chk_purchase_quantity
        CHECK (quantity > 0),

    CONSTRAINT chk_purchase_amount
        CHECK (total_amount >= 0),

    CONSTRAINT chk_purchase_status
        CHECK (
            status IN (
                'CONFIRMED',
                'PARTIALLY_REFUNDED',
                'REFUNDED'
            )
        )
);

-- =====================================================
-- 4. TICKET (ENTRADAS)
-- =====================================================

CREATE TABLE IF NOT EXISTS tickets (
    ticket_id SERIAL PRIMARY KEY,
    purchase_id INTEGER NOT NULL,
    ticket_code VARCHAR(100) NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'VALID',

    CONSTRAINT fk_ticket_purchase FOREIGN KEY (purchase_id)
        REFERENCES purchases(purchase_id),

    CONSTRAINT chk_ticket_status
        CHECK (
            status IN (
                'VALID',
                'REFUNDED'
            )
        )
);

-- =====================================================
-- 5. REFUND (DEVOLUCIONES)
-- =====================================================

CREATE TABLE IF NOT EXISTS refunds (
    refund_id SERIAL PRIMARY KEY,
    purchase_id INTEGER NOT NULL,
    requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP,
    amount NUMERIC(10,2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',

    CONSTRAINT fk_refund_purchase FOREIGN KEY (purchase_id)
        REFERENCES purchases(purchase_id),

    CONSTRAINT chk_refund_amount
        CHECK (amount >= 0),

    CONSTRAINT chk_refund_status
        CHECK (
            status IN (
                'APPROVED',
                'REJECTED'
            )
        ),

    CONSTRAINT chk_refund_dates
        CHECK (
            resolved_at IS NULL
            OR resolved_at >= requested_at
        ),

    CONSTRAINT chk_refund_resolution
        CHECK (
            (status = 'PENDING' AND resolved_at IS NULL)
            OR
            (status IN ('APPROVED', 'REJECTED')
                AND resolved_at IS NOT NULL)
        )
);

-- =====================================================
-- 6. REFUND_DETAIL (DETALLES DE DEVOLUCIÓN)
-- =====================================================

CREATE TABLE IF NOT EXISTS refund_details (
    refund_id INTEGER NOT NULL,
    ticket_id INTEGER NOT NULL,
    refunded_amount NUMERIC(10,2) NOT NULL,

    PRIMARY KEY (refund_id, ticket_id),

    CONSTRAINT fk_refund_detail_refund FOREIGN KEY (refund_id)
        REFERENCES refunds(refund_id),

    CONSTRAINT fk_refund_detail_ticket FOREIGN KEY (ticket_id)
        REFERENCES tickets(ticket_id),

    CONSTRAINT uq_refund_detail_ticket
        UNIQUE (ticket_id),

    CONSTRAINT chk_refunded_amount
        CHECK (refunded_amount >= 0)
);

-- =====================================================
-- ÍNDICES
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_purchases_user_id
    ON purchases(user_id);

CREATE INDEX IF NOT EXISTS idx_purchases_event_id
    ON purchases(event_id);

CREATE INDEX IF NOT EXISTS idx_tickets_purchase_id
    ON tickets(purchase_id);

CREATE INDEX IF NOT EXISTS idx_refunds_purchase_id
    ON refunds(purchase_id);
