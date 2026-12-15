/**
 * The host contract version this SDK describes. It changes only when an
 * existing field, event payload, or behavior is removed or altered. Additions
 * keep the same version.
 */
export const HOST_API_VERSION = 1;

/** Pack `apiVersion` values this host can load. */
export const SUPPORTED_API_VERSIONS: readonly number[] = Object.freeze([HOST_API_VERSION]);
