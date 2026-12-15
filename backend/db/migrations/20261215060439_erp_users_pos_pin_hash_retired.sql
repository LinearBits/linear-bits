-- Migration: 20261215060439_erp_users_pos_pin_hash_retired.sql
-- Created by `npm run new-migration -- erp_users_pos_pin_hash_retired`
--
-- users.pos_pin_hash is not read or written by any code: till PINs live on the
-- employee record (employees.pos_pin_hash), one per company. A value left in
-- the column is a stale credential hash, so it is cleared, and the column is
-- marked retired. It is dropped in a later release (expand/contract: the
-- release still serving may select the users row's columns).

-- An earlier migration of the same run may have narrowed the session's
-- search_path (SET without LOCAL outlives its file), and on a new database the
-- database default is not in effect yet: name every schema this file needs.
SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    UPDATE users SET pos_pin_hash = NULL WHERE pos_pin_hash IS NOT NULL;

    COMMENT ON COLUMN users.pos_pin_hash IS
        'Retired: unused. Till PINs are employees.pos_pin_hash. Always NULL; to be dropped.';
END
$erp$;
