/**
 * draft-js (and fbjs underneath it) reads Node's `global` at module
 * evaluation; the browser bundle has only `globalThis`. Imported before
 * draft-js so it is evaluated first.
 */
const scope = globalThis as typeof globalThis & { global?: typeof globalThis };
if (typeof scope.global === 'undefined') scope.global = globalThis;

export {};
