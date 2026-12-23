-- A reservation keeps its table for the time the company's seating rule gives
-- it (turn_minutes; empty is two hours), and records the deposit the rule asks
-- for: due, then held, then returned, kept, or used as the guest's credit.
DO $$
BEGIN
    IF to_regclass('reservations') IS NULL THEN
        RETURN;
    END IF;
    ALTER TABLE reservations
        ADD COLUMN IF NOT EXISTS turn_minutes integer,
        ADD COLUMN IF NOT EXISTS deposit_status text,
        ADD COLUMN IF NOT EXISTS deposit_amount numeric(18, 4),
        ADD COLUMN IF NOT EXISTS deposit_payment_id text,
        ADD COLUMN IF NOT EXISTS deposit_move_id text,
        ADD COLUMN IF NOT EXISTS deposit_request_key text,
        ADD COLUMN IF NOT EXISTS deposit_note text;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reservations_turn_minutes_chk' AND conrelid = to_regclass('reservations')) THEN
        ALTER TABLE reservations ADD CONSTRAINT reservations_turn_minutes_chk
            CHECK (turn_minutes IS NULL OR turn_minutes BETWEEN 15 AND 720);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reservations_deposit_chk' AND conrelid = to_regclass('reservations')) THEN
        ALTER TABLE reservations ADD CONSTRAINT reservations_deposit_chk CHECK (
            deposit_status IS NULL OR (
                deposit_status IN ('due', 'held', 'returned', 'kept', 'used', 'waived')
                AND deposit_amount > 0
                AND (deposit_status IN ('due', 'waived') OR deposit_payment_id IS NOT NULL)
                AND (deposit_status <> 'held' OR customer_id IS NOT NULL)
            )
        );
    END IF;

    -- Deposits still held are few: the ones waiting for a decision are found here.
    CREATE INDEX IF NOT EXISTS reservations_deposit_held_idx
        ON reservations (tenant_id, company_id, reservation_time) WHERE deposit_status = 'held';
END $$;
