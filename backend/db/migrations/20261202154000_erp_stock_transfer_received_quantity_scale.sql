DO $erp$
BEGIN
    ALTER TABLE stock_transfer_items ALTER COLUMN received_quantity TYPE numeric(19,4);
END
$erp$;
