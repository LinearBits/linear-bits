export const MAX_ROUTE_GZIP_BYTES = 500 * 1024;
export const MAX_ROUTE_DEFERRED_FILES = 100;

export function violatesExclusiveBudget(value, limit) {
  return value >= limit;
}
