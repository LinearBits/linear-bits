import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

/** The query the setters wrote in the running event, before the router renders it. */
let written: { readonly key: string; readonly search: string; readonly pushed: boolean } | null =
  null;

/** A `''` fallback reads as any string, so `useQueryParam('q', '')` needs no type argument. */
type QueryValue<T extends string> = [T] extends [''] ? string : T;

interface QueryWrite {
  /** Add a history entry for a step the back button should undo (replace otherwise). */
  readonly push?: boolean | undefined;
  /** Other params to drop in the same write (`['page']`: a new search starts on page one). */
  readonly resets?: readonly string[] | undefined;
}

type QuerySetter<V> = (next: V | null, how?: QueryWrite) => void;

/**
 * One piece of shareable view state (a tab, segment, search, or selection)
 * kept in the URL query (`?tab=open`), so a link reopens the same view. Other
 * params are left alone, the fallback is never written (clean URLs) unless
 * `pin` asks for it, and a value outside `allowed` reads as the fallback. An
 * empty value (`?from=`) reads as the fallback too, unless `keepEmpty` makes
 * `''` a value of its own (then include `''` in `T`). Changes replace the
 * history entry (typing, filtering); pass `{ push: true }` for a step the back
 * button should undo, and `{ resets: ['page'] }` to drop other params in the
 * same write. The setter builds on the URL as it is when it runs, so a
 * debounced or late call keeps params changed since, and several setters in
 * one event all land in one URL and add at most one history entry.
 */
export function useQueryParam<T extends string>(
  name: string,
  fallback: T,
  opts: {
    readonly allowed?: readonly T[] | undefined;
    readonly keepEmpty?: boolean | undefined;
    /** Write a value even when it equals the fallback (a fallback that moves, such as today). */
    readonly pin?: boolean | undefined;
  } = {},
): readonly [QueryValue<T>, QuerySetter<QueryValue<T>>] {
  const location = useLocation();
  const navigate = useNavigate();
  const live = useRef({ key: location.key, search: location.search });
  live.current = { key: location.key, search: location.search };
  const raw = new URLSearchParams(location.search).get(name);
  const { allowed, keepEmpty = false, pin = false } = opts;
  const value =
    raw !== null &&
    (raw !== '' || keepEmpty) &&
    (!allowed || (allowed as readonly string[]).includes(raw))
      ? raw
      : fallback;
  const setValue = useCallback(
    (next: string | null, how: QueryWrite = {}) => {
      const { key, search } = live.current;
      const prior = written?.key === key ? written : null;
      const out = new URLSearchParams(prior ? prior.search : search);
      if (next === null || (next === fallback && !pin) || (next === '' && !keepEmpty)) {
        out.delete(name);
      } else {
        out.set(name, next);
      }
      for (const other of how.resets ?? []) if (other !== name) out.delete(other);
      const query = out.toString();
      const nextSearch = query ? `?${query}` : '';
      if (written === null) {
        queueMicrotask(() => {
          written = null;
        });
      }
      const pushed = prior?.pushed === true;
      const push = how.push === true && !pushed;
      written = { key, search: nextSearch, pushed: pushed || push };
      void navigate({ search: nextSearch }, { replace: !push });
    },
    [navigate, name, fallback, keepEmpty, pin],
  );
  return [value as QueryValue<T>, setValue] as const;
}

/** Typing rests this long before the URL follows: well under Safari's ~100 history writes per 10 s. */
const TEXT_DELAY_MS = 300;

/**
 * Free text kept in the URL (`?q=`), for a search box. React Router applies
 * URL changes in a transition, so an input bound straight to `useQueryParam`
 * can lose keystrokes and its caret; this one types into local state and
 * writes the URL (replace) once typing rests, or at once when cleared. Back,
 * Forward, or an external change to this query replaces the text and drops a
 * pending write. Changes to other query params preserve the draft. `resets`
 * names params the same write drops (`['page']`), so a paged list returns to
 * page one when the search lands, not on the first key. Returns the text for
 * the input and for local filtering, its setter, and `applied`: the value in
 * the URL, for a server read that should not run on every key.
 */
export function useQueryText(
  name: string,
  opts: { readonly resets?: readonly string[] | undefined } = {},
): readonly [text: string, setText: (next: string) => void, applied: string] {
  const [applied, setApplied] = useQueryParam(name, '');
  const { key: locationKey } = useLocation();
  const navigationType = useNavigationType();
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const own = useRef<readonly string[]>([]);
  const seen = useRef({ applied, locationKey });
  const resets = useRef(opts.resets);
  resets.current = opts.resets;

  useEffect(() => {
    const previous = seen.current;
    seen.current = { applied, locationKey };
    const traversedHistory = navigationType === 'POP' && locationKey !== previous.locationKey;
    const echo =
      !traversedHistory && navigationType === 'REPLACE' ? own.current.indexOf(applied) : -1;
    if (echo !== -1) {
      own.current = own.current.slice(echo + 1);
      return;
    }
    if (!traversedHistory && applied === previous.applied) return;
    own.current = [];
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    setDraft(null);
  }, [applied, locationKey, navigationType]);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  const setText = useCallback(
    (next: string) => {
      setDraft(next);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      const write = () => {
        timer.current = null;
        if (own.current.length === 0 && next === seen.current.applied) return;
        own.current = [...own.current, next];
        setApplied(next, { resets: resets.current });
      };
      if (next === '') write();
      else timer.current = setTimeout(write, TEXT_DELAY_MS);
    },
    [setApplied],
  );

  return [draft ?? applied, setText, applied] as const;
}
