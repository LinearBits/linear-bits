DO $erp$
BEGIN
    CREATE INDEX idx_customer_subscriptions_cancelled_at
        ON customer_subscriptions (tenant_id, company_id, cancelled_at)
        WHERE status = 'cancelled';
END
$erp$;
