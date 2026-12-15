/**
 * Single source of truth for the company/marketing site copy.
 * Keeping it declarative makes it trivial to later source any slice of this from
 * the backend (`GET /api/company/overview`) without touching the components.
 */

export * from './services';
export * from './sections';
