DO $erp$
BEGIN
    ALTER TABLE customer_subscriptions ADD COLUMN billing_anchor date;
END
$erp$;
