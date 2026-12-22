import { useQuery } from '@tanstack/react-query';
import { queryClient } from '../query/queryClient';

const CACHE_TTL_MS = 15 * 60 * 1000;
const SESSION_KEY_PREFIX = 'lb:gh-stars:';

interface StarCacheEntry {
  readonly count: number;
  readonly fetchedAt: number;
}

function readSessionStars(repo: string, now: number): number | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(`${SESSION_KEY_PREFIX}${repo}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StarCacheEntry>;
    if (
      typeof parsed.count === 'number' &&
      typeof parsed.fetchedAt === 'number' &&
      now - parsed.fetchedAt < CACHE_TTL_MS
    ) {
      return parsed.count;
    }
  } catch {
    // Session storage can be blocked in private browsing; ignore.
  }
  return null;
}

function writeSessionStars(repo: string, count: number, now: number): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const entry: StarCacheEntry = { count, fetchedAt: now };
      window.sessionStorage.setItem(`${SESSION_KEY_PREFIX}${repo}`, JSON.stringify(entry));
    }
  } catch {
    // Ignore storage quota / privacy errors.
  }
}

export function useGitHubRepoStars(repo: string, enabled = true): number | null {
  const { data } = useQuery<number | null>(
    {
      queryKey: ['public', 'github-stars', repo] as const,
      // Loopback-only audits and offline installs switch every outside call off.
      enabled:
        enabled &&
        typeof fetch === 'function' &&
        import.meta.env.VITE_DISABLE_EXTERNAL_ANALYTICS !== '1',
      staleTime: CACHE_TTL_MS,
      queryFn: async ({ signal }) => {
        const cached = readSessionStars(repo, Date.now());
        if (cached !== null) return cached;
        try {
          const res = await fetch(`https://api.github.com/repos/${repo}`, {
            headers: { Accept: 'application/vnd.github+json' },
            signal,
          });
          if (!res.ok) return null;
          const payload = (await res.json()) as { stargazers_count?: unknown } | null;
          if (
            payload &&
            typeof payload.stargazers_count === 'number' &&
            payload.stargazers_count >= 0
          ) {
            writeSessionStars(repo, payload.stargazers_count, Date.now());
            return payload.stargazers_count;
          }
        } catch {
          // Offline, rate-limited, or aborted — fall back cleanly to the static label.
        }
        return null;
      },
    },
    queryClient,
  );
  return data ?? readSessionStars(repo, Date.now());
}

/** Test helper to reset cached GitHub star entries between test cases. */
export function resetGitHubStarsCache(): void {
  queryClient.removeQueries({ queryKey: ['public', 'github-stars'] });
}
