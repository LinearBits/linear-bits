/**
 * Shrink-only ceiling table for production TypeScript files exceeding
 * `MAX_PRODUCTION_FILE_LINES` (600 LOC).
 *
 * Re-seed with: `node web/scripts/gates/check-file-size.mjs --print-ratchet`
 */
export const MAX_PRODUCTION_FILE_LINES = 600;

export const FILE_SIZE_RATCHET = {};
