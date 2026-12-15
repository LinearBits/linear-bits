/**
 * Own-property check that also narrows `key` to `keyof T` when `T` has literal
 * keys; an index signature (`Record<string, …>`) keeps the plain boolean form so
 * the key is not narrowed to `never` on the miss branch.
 */
export function hasOwn<T extends object>(
  value: T & (string extends keyof T ? never : unknown),
  key: PropertyKey,
): key is keyof T;
export function hasOwn(value: object, key: PropertyKey): boolean;
export function hasOwn(value: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}
