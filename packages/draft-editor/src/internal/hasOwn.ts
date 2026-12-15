export function hasOwn<T extends object>(
  value: T & (string extends keyof T ? never : unknown),
  key: PropertyKey,
): key is keyof T;
export function hasOwn(value: object, key: PropertyKey): boolean;
export function hasOwn(value: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}
