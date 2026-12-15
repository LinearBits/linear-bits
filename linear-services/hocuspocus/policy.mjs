/**
 * Connection policy for the relay: origin admission, what a socket may cost
 * before it has authenticated, live authorization re-checks, Yjs frame & rate
 * guards, and the persistence health that /healthz reports.
 *
 * These live outside server.mjs so every rule is unit-testable without booting
 * a websocket server and a Postgres pool.
 */
export * from './policy-admission.mjs';
export * from './policy-authz.mjs';
export * from './policy-yjs.mjs';
