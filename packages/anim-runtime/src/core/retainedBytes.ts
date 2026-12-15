const hasOwn = Object.prototype.hasOwnProperty;

/** Approximate retained JS and external bytes, stopping once a budget is exceeded. */
export function estimateRetainedBytes(
  value: unknown,
  limit: number,
  seen: WeakSet<object> = new WeakSet<object>(),
): number {
  if (limit <= 0) return 0;
  if (value === null || typeof value !== 'object') {
    return typeof value === 'string' ? 16 + value.length * 2 : 8;
  }
  const pending: unknown[] = [value];
  let bytes = 0;
  while (pending.length > 0 && bytes <= limit) {
    const next = pending.pop();
    if (typeof next === 'string') {
      bytes += 16 + next.length * 2;
      continue;
    }
    if (next === null || typeof next !== 'object') {
      bytes += 8;
      continue;
    }
    if (seen.has(next)) continue;
    seen.add(next);
    bytes += 32;
    if (ArrayBuffer.isView(next)) {
      const buffer = next.buffer;
      if (!seen.has(buffer)) {
        seen.add(buffer);
        bytes += buffer.byteLength;
      }
    } else if (
      next instanceof ArrayBuffer ||
      (typeof SharedArrayBuffer !== 'undefined' && next instanceof SharedArrayBuffer)
    ) {
      bytes += next.byteLength;
    } else if (typeof Blob !== 'undefined' && next instanceof Blob) {
      bytes += next.size;
    } else if (Array.isArray(next)) {
      bytes += next.length * 8;
      if (bytes > limit) return bytes;
      for (const item of next) {
        if (typeof item === 'string') bytes += 16 + item.length * 2;
        else if (item !== null && typeof item === 'object') pending.push(item);
        if (bytes > limit) return bytes;
      }
    } else if (next instanceof Map) {
      bytes += next.size * 16;
      if (bytes > limit) return bytes;
      for (const [key, item] of next) pending.push(key, item);
    } else if (next instanceof Set) {
      bytes += next.size * 8;
      if (bytes > limit) return bytes;
      for (const item of next) pending.push(item);
    } else {
      for (const key in next) {
        if (hasOwn.call(next, key)) {
          bytes += key.length * 2 + 8;
          if (bytes > limit) return bytes;
          const val = (next as Record<string, unknown>)[key];
          if (typeof val === 'string') {
            bytes += 16 + val.length * 2;
          } else if (val === null || typeof val !== 'object') {
            bytes += 8;
          } else {
            pending.push(val);
          }
          if (bytes > limit) return bytes;
        }
      }
    }
  }
  return bytes;
}
