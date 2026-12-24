/**
 * Shared Vitest setup — extend here for global DOM shims or matchers.
 * Tests that need a browser environment set @vitest-environment happy-dom per file.
 */

// `waitFor` has its own 1s timeout that `testTimeout` does not govern. Pre-push
// fans ~1700 files across workers; the machine saturates, and genuinely-correct
// async assertions time out at random — the suite failed in a different file on
// each of three runs. Give async utils the same headroom as the test timeout so
// a slow machine reports real failures instead of scheduling noise.
import { configure } from '@testing-library/dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach } from 'vitest';
import { createAppRuntime, registerQueryRuntime } from '@/lib/runtime/createAppRuntime';
import { installAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { queryClient } from '@/platform/api/query/queryClient';
import { createDefaultQueryClient } from '@/platform/api/query/runtimeQueries';

registerQueryRuntime({
  createClient: createDefaultQueryClient,
  Provider: QueryClientProvider,
});

configure({ asyncUtilTimeout: 10_000 });

function createMemoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear() {
      values.clear();
    },
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(values.keys())[index] ?? null;
    },
    removeItem(key: string) {
      values.delete(key);
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
  };
}

function hasStorageApi(storage: Storage | null | undefined): storage is Storage {
  return (
    !!storage &&
    typeof storage.clear === 'function' &&
    typeof storage.getItem === 'function' &&
    typeof storage.setItem === 'function' &&
    typeof storage.removeItem === 'function'
  );
}

const windowStorage = typeof window === 'undefined' ? null : window.localStorage;
const storage = hasStorageApi(windowStorage) ? windowStorage : createMemoryStorage();

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: storage,
});

const windowSessionStorage = typeof window === 'undefined' ? null : window.sessionStorage;
const sessionStoragePolyfill = hasStorageApi(windowSessionStorage)
  ? windowSessionStorage
  : createMemoryStorage();

Object.defineProperty(globalThis, 'sessionStorage', {
  configurable: true,
  value: sessionStoragePolyfill,
});

const nativeFetch = globalThis.fetch?.bind(globalThis);
let unexpectedNetwork: string[] = [];

if (nativeFetch) {
  Object.defineProperty(globalThis, 'fetch', {
    configurable: true,
    writable: true,
    value: (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const isLoopbackTestServer =
        /^https?:\/\//i.test(url) && new URL(url).hostname === '127.0.0.1';
      if (/^https?:\/\//i.test(url) && !isLoopbackTestServer) {
        unexpectedNetwork.push(`${init?.method ?? 'GET'} ${url}`);
        return Promise.reject(new Error(`Unexpected network request in unit test: ${url}`));
      }
      return nativeFetch(input, init);
    },
  });
}

// State held by one test's runtime must not reach the next.
afterEach(() => installAppRuntime(createAppRuntime()));

beforeEach(() => {
  unexpectedNetwork = [];
});

afterEach(() => {
  // One server-state cache per test: a read cached by one case must not
  // answer the next one's.
  queryClient.clear();
  if (unexpectedNetwork.length > 0) {
    throw new Error(`Unexpected network requests:\n${unexpectedNetwork.join('\n')}`);
  }
});
