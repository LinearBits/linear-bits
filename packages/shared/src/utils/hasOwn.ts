/** Safe `Object.prototype.hasOwnProperty` check resilient to `__proto__` / prototype keys. */
export function hasOwn<T extends object>(obj: T, key: PropertyKey): key is keyof T {
  return Object.prototype.hasOwnProperty.call(obj, key);
}
