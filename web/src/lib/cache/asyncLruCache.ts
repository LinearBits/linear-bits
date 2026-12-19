interface CacheEntry<V> {
  promise: Promise<V>;
  resolvedAt: number | null;
  hasValue: boolean;
  value?: V;
}

export interface AsyncLruCacheOptions<K, V> {
  maxResolved?: number;
  ttlMs?: number;
  keep?: (value: V, key: K) => boolean;
  now?: () => number;
}

const DEFAULT_MAX_RESOLVED = 32;
const DEFAULT_TTL_MS = 10 * 60 * 1_000;

/** Bounded resolved-value LRU that also deduplicates in-flight async loads. */
export class AsyncLruCache<K, V> {
  private readonly entries = new Map<K, CacheEntry<V>>();
  private readonly maxResolved: number;
  private readonly ttlMs: number;
  private readonly keep: (value: V, key: K) => boolean;
  private readonly now: () => number;

  constructor(options: AsyncLruCacheOptions<K, V> = {}) {
    this.maxResolved = Math.max(
      1,
      typeof options.maxResolved === 'number' && Number.isFinite(options.maxResolved)
        ? options.maxResolved
        : DEFAULT_MAX_RESOLVED,
    );
    this.ttlMs = Math.max(
      0,
      typeof options.ttlMs === 'number' && Number.isFinite(options.ttlMs)
        ? options.ttlMs
        : DEFAULT_TTL_MS,
    );
    this.keep = options.keep ?? (() => true);
    this.now = options.now ?? (() => Date.now());
  }

  /** Synchronous read of a cached resolved value without starting a load. */
  peek(key: K): V | undefined {
    this.prune();
    const cached = this.entries.get(key);
    if (!cached || !cached.hasValue) return undefined;
    this.entries.delete(key);
    this.entries.set(key, cached);
    return cached.value;
  }

  getOrLoad(key: K, load: () => Promise<V>): Promise<V> {
    this.prune();
    const cached = this.entries.get(key);
    if (cached) {
      this.entries.delete(key);
      this.entries.set(key, cached);
      return cached.promise;
    }

    const entry: CacheEntry<V> = { resolvedAt: null, hasValue: false } as CacheEntry<V>;
    const pending = load().then(
      (value) => {
        if (this.entries.get(key) === entry) {
          if (!this.keep(value, key)) {
            this.entries.delete(key);
          } else {
            entry.resolvedAt = this.now();
            entry.hasValue = true;
            entry.value = value;
            this.entries.delete(key);
            this.entries.set(key, entry);
            this.prune();
          }
        }
        return value;
      },
      (error: unknown) => {
        if (this.entries.get(key) === entry) this.entries.delete(key);
        throw error;
      },
    );
    entry.promise = pending;
    this.entries.set(key, entry);
    return pending;
  }

  delete(key: K): void {
    this.prune();
    this.entries.delete(key);
  }

  deleteWhere(predicate: (key: K) => boolean): void {
    this.prune();
    for (const key of this.entries.keys()) {
      if (predicate(key)) this.entries.delete(key);
    }
  }

  clear(): void {
    this.entries.clear();
  }

  /** Test/diagnostic count; access also performs the required eager pruning. */
  get size(): number {
    this.prune();
    return this.entries.size;
  }

  private prune(): void {
    const now = this.now();
    let resolved = 0;
    for (const [key, entry] of this.entries) {
      if (entry.resolvedAt != null && now - entry.resolvedAt >= this.ttlMs) {
        this.entries.delete(key);
        continue;
      }
      if (entry.resolvedAt != null) resolved += 1;
    }
    if (resolved <= this.maxResolved) return;
    for (const [key, entry] of this.entries) {
      if (entry.resolvedAt == null) continue;
      this.entries.delete(key);
      resolved -= 1;
      if (resolved <= this.maxResolved) break;
    }
  }
}
