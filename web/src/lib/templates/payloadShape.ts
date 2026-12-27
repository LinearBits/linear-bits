/** What a surface's templates are made of, learned from the ones it ships. */
interface PayloadShape {
  readonly kinds: ReadonlySet<Kind>;
  /** Keys of an object, and whether every sample has them. */
  readonly keys: ReadonlyMap<string, { readonly shape: PayloadShape; readonly always: boolean }>;
  readonly item: PayloadShape | null;
}

type Kind = 'list' | 'object' | 'plain';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const kindOf = (value: unknown): Kind =>
  Array.isArray(value) ? 'list' : isObject(value) ? 'object' : 'plain';

export function payloadShape(samples: readonly unknown[]): PayloadShape {
  const objects = samples.filter(isObject);
  const items = samples.filter(Array.isArray).flat() as readonly unknown[];
  const names = new Set(objects.flatMap((sample) => Object.keys(sample)));
  return {
    kinds: new Set(samples.map(kindOf)),
    keys: new Map(
      [...names].map((name) => {
        const held = objects.filter((sample) => Object.hasOwn(sample, name));
        return [
          name,
          {
            shape: payloadShape(held.map((sample) => sample[name])),
            always: held.length === objects.length,
          },
        ];
      }),
    ),
    item: items.length > 0 ? payloadShape(items) : null,
  };
}

/**
 * Whether a saved payload can be read as one of these: a list where the surface
 * reads a list, an object where it reads an object. It can come from a file, so
 * the page must not trust it. Numbers, text and blanks are not told apart: a form
 * keeps a number as text, and a template must never vanish over that. A `partial`
 * one keeps only the parts its maker picked, so a missing part is no fault.
 */
export function fitsShape(shape: PayloadShape, value: unknown, partial = false): boolean {
  if (shape.kinds.size === 0) return true;
  if (!shape.kinds.has(kindOf(value))) return false;
  if (Array.isArray(value)) {
    const { item } = shape;
    return item === null || value.every((entry) => fitsShape(item, entry));
  }
  if (!isObject(value)) return true;
  return [...shape.keys].every(([name, { shape: inner, always }]) => {
    const held = value[name];
    if (held === undefined || held === null) return partial || !always || inner.kinds.has('plain');
    return fitsShape(inner, held);
  });
}
