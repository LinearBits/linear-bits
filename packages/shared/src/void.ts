/**
 * Shared frozen empty references so React components, selectors, and memoized
 * hooks never allocate fresh `[]` / `{}` literals as fallback values.
 */
export const EMPTY_ARR: readonly never[] = Object.freeze([]);
export const EMPTY_OBJ: Readonly<Record<string, never>> = Object.freeze({});
