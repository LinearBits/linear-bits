import { apiServerHttpBase } from '@linearbits/shared/api';

/**
 * HTTP(S) base for backend REST and WebSocket upgrade URLs.
 *
 * Three copies of this rule used to disagree about what to do when no env var
 * was baked in, which is how production ended up dialling a port nothing
 * exposes. `@linearbits/shared/api` now owns the resolution order; this module
 * only re-exports it for the app's existing import paths.
 */
export { apiServerHttpBase };
