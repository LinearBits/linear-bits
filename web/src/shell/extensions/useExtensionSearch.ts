import { useEffect, useMemo, useRef, useState } from 'react';
import { canAccessExtension } from '@/lib/extensions/access';
import {
  getExtensionCommands,
  getExtensionModuleAccess,
  getExtensionSearchProviders,
  getPlatformModuleBasePath,
  isExtensionEnabled,
} from '@/lib/extensions/contributions';
import { reportExtensionError } from '@/lib/extensions/events';
import { productModeForPathname, type ActiveProductMode } from '@/lib/navigation/productMode';
import type { SearchHit } from '@/lib/search';
import { createPlatformHost } from './createPlatformHost';
import { useExtensionHostServices } from './ExtensionFrame';

export interface ExtensionPaletteCommand {
  id: string;
  label: string;
  hint?: string;
  keywords?: string[];
  run: () => void;
}

const EMPTY_EXTENSION_HITS: SearchHit[] = [];

/** Per-provider execution ceiling so one slow extension never stalls Global Search. */
const SEARCH_PROVIDER_TIMEOUT_MS = 1500;

async function withSearchTimeout<T>(work: Promise<T> | T, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Extension search provider timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([Promise.resolve(work), timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function validOwnedSearchPath(owner: string, path: string, basePath?: string): string | null {
  const trimmed = String(path).trim();
  const splitAt = trimmed.search(/[?#]/);
  const rawPathname = splitAt === -1 ? trimmed : trimmed.slice(0, splitAt);
  const suffix = splitAt === -1 ? '' : trimmed.slice(splitAt);
  if (
    rawPathname.includes('\\') ||
    /%2e|%2f|%5c/i.test(rawPathname) ||
    // The URL parser drops tabs and newlines, so `.\t.` would resolve as `..`.
    // eslint-disable-next-line no-control-regex -- rejecting control characters is the point
    /[\u0000-\u001f\u007f]/.test(rawPathname) ||
    rawPathname.split('/').some((segment) => segment === '.' || segment === '..')
  ) {
    return null;
  }
  const cleaned = rawPathname.replace(/^\/+|\/+$/g, '');
  const cleanBase = basePath?.replace(/^\/+|\/+$/g, '');
  if (cleanBase && (cleaned === cleanBase || cleaned.startsWith(`${cleanBase}/`))) {
    return `/${cleaned}${suffix}`;
  }
  if (cleaned === `erp/${owner}` || cleaned.startsWith(`erp/${owner}/`)) {
    return `/${cleaned}${suffix}`;
  }
  if (cleaned === `ext/${owner}` || cleaned.startsWith(`ext/${owner}/`)) {
    return `/${cleaned}${suffix}`;
  }
  if (cleaned === owner || cleaned.startsWith(`${owner}/`)) {
    return `/ext/${cleaned}${suffix}`;
  }
  return null;
}

function extensionOwnerMatchesMode(owner: string, mode: ActiveProductMode): boolean {
  const basePath = getPlatformModuleBasePath(owner);
  if (basePath) return productModeForPathname(basePath) === mode;
  return mode === 'learn';
}

/**
 * Supplies extension & platform-module `⌘K` commands and debounced dynamic
 * search hits, isolating errors per owner so one module never disrupts search.
 */
export function useExtensionSearch(
  open: boolean,
  query: string,
  timeoutMs: number = SEARCH_PROVIDER_TIMEOUT_MS,
  mode: ActiveProductMode = 'learn',
): {
  extensionCommands: ExtensionPaletteCommand[];
  extensionHits: SearchHit[];
} {
  const services = useExtensionHostServices();
  const servicesRef = useRef(services);
  servicesRef.current = services;
  const { signedIn, staff, adminTier, jobs } = services.viewer;
  const viewer = useMemo(
    () => ({
      signedIn,
      staff,
      displayName: servicesRef.current.viewer.displayName,
      adminTier,
      jobs,
    }),
    [signedIn, staff, adminTier, jobs],
  );
  const [extensionHits, setExtensionHits] = useState<SearchHit[]>(EMPTY_EXTENSION_HITS);
  const requestSeq = useRef(0);

  const extensionCommands = useMemo<ExtensionPaletteCommand[]>(() => {
    return getExtensionCommands().flatMap(({ owner, command }) => {
      if (!extensionOwnerMatchesMode(owner, mode)) return [];
      if (!isExtensionEnabled(owner, command.featureFlag, servicesRef.current)) return [];
      if (!canAccessExtension([getExtensionModuleAccess(owner), command.access], viewer)) {
        return [];
      }
      return [
        {
          id: `ext-cmd:${command.id}`,
          label: command.title,
          hint: command.subtitle ?? owner,
          keywords: [...(command.keywords ?? []), owner, 'module'],
          run: () => {
            const host = createPlatformHost(servicesRef.current, owner);
            void Promise.resolve()
              .then(() => command.run(host))
              .catch((error: unknown) => reportExtensionError(owner, error));
          },
        },
      ];
    });
  }, [mode, viewer]);

  useEffect(() => {
    const currentServices = servicesRef.current;
    const trimmed = query.trim();
    const providers = getExtensionSearchProviders().filter((entry) => {
      if (!extensionOwnerMatchesMode(entry.owner, mode)) return false;
      if (!isExtensionEnabled(entry.owner, entry.provider.featureFlag, currentServices))
        return false;
      if (
        !canAccessExtension([getExtensionModuleAccess(entry.owner), entry.provider.access], viewer)
      ) {
        return false;
      }
      return true;
    });
    if (!open || trimmed.length < 2 || !providers.length) {
      requestSeq.current += 1;
      setExtensionHits(EMPTY_EXTENSION_HITS);
      return;
    }

    const seq = ++requestSeq.current;
    void Promise.all(
      providers.map(async ({ owner, provider }) => {
        try {
          const results = await withSearchTimeout(
            provider.search(trimmed, createPlatformHost(servicesRef.current, owner)),
            timeoutMs,
          );
          if (!Array.isArray(results)) return [];
          const basePath = getPlatformModuleBasePath(owner);
          return results.flatMap<SearchHit>((item) => {
            const target = validOwnedSearchPath(owner, item.path, basePath);
            if (!target || !item.title?.trim()) return [];
            return [
              {
                kind: 'action',
                id: `ext-hit:${owner}:${item.id}`,
                title: item.title,
                subtitle: item.subtitle ?? provider.label,
                score: 85,
                run: () => servicesRef.current.navigate(target),
              },
            ];
          });
        } catch (error) {
          reportExtensionError(owner, error);
          return [];
        }
      }),
    ).then((batches) => {
      if (seq !== requestSeq.current) return;
      const merged = batches.flat();
      setExtensionHits(merged.length ? merged : EMPTY_EXTENSION_HITS);
    });
  }, [open, query, viewer, timeoutMs, mode]);

  return { extensionCommands, extensionHits };
}
