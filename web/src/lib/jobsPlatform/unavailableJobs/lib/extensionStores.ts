export const EXTENSION_STORE_KEYS = [] as const;
export type ExtensionStoreKey = (typeof EXTENSION_STORE_KEYS)[number];
export type ExtensionStoreLabel = never;
export const EXTENSION_STORE_LABELS = {};
export const EXTENSION_MARKETPLACE_HOSTS = {};
export const DEFAULT_CHROME_EXTENSION_STORE_URL = '';

export function trustedStoreHref(_store: string, _href: unknown): string | undefined {
  return undefined;
}
