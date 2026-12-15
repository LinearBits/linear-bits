export function normalizeGamePluginId(pluginId: string | null | undefined): string | null {
  if (typeof pluginId !== 'string') return null;
  const normalized = pluginId.trim().toLowerCase();
  return normalized || null;
}

export interface PrefixedGameIdentity<Prefix extends string> {
  tryForPlugin(pluginId: string | null | undefined): `${Prefix}${string}` | null;
  forPlugin(pluginId: string): `${Prefix}${string}`;
  is(value: unknown): value is `${Prefix}${string}`;
  pluginIdFrom(value: string): string | null;
}

/** `${prefix}${normalized plugin id}` — the identity every per-problem game family shares. */
export function prefixedGameId<Prefix extends string>(
  prefix: Prefix,
  label: string,
): PrefixedGameIdentity<Prefix> {
  type GameId = `${Prefix}${string}`;
  const tryForPlugin = (pluginId: string | null | undefined): GameId | null => {
    const normalized = normalizeGamePluginId(pluginId);
    return normalized ? `${prefix}${normalized}` : null;
  };
  const is = (value: unknown): value is GameId =>
    typeof value === 'string' &&
    value.startsWith(prefix) &&
    tryForPlugin(value.slice(prefix.length)) === value;
  return {
    tryForPlugin,
    forPlugin: (pluginId) => {
      const gameId = tryForPlugin(pluginId);
      if (!gameId) throw new TypeError(`${label} plugin id must not be empty`);
      return gameId;
    },
    is,
    pluginIdFrom: (value) => (is(value) ? value.slice(prefix.length) : null),
  };
}
