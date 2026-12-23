-- Migration: 20261223180200_erp_ws_tickets.sql
--
-- A browser opens its live connection with a ticket that works once and for 30
-- seconds. The tickets were kept in the memory of the server that gave them, so
-- with two servers on one database the connection failed whenever it reached the
-- other one. They are now kept here (or in Redis when it is configured).
--
-- The row holds a hash of the ticket and the sign-in sealed with a key made from
-- the ticket itself, so the table alone signs nobody in. It belongs to the
-- server and is read before the workspace is known: there is no tenant_id.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS ws_tickets (
    ticket_hash text PRIMARY KEY,
    sealed      text NOT NULL,
    expires_at  timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS ws_tickets_expires_idx ON ws_tickets (expires_at);
