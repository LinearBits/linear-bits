import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  accountQuery,
  invalidateAccountQueries,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { listAdminUsers } from '@linearbits/shared/api/adminUsersApi';
import {
  adminEmailAllowed,
  normalizeAdminEmailDomains,
  normalizeAdminModuleGrants,
  type AdminGrantLevel,
  type AdminModuleGrants,
  type AdminModuleId,
} from '@linearbits/shared/permissions';
import { fetchAccessPolicy, grantsOf, saveAdminAccess, type AdminAccessRow } from './accessApi';

type AccessDraft = {
  role: string;
  grants: AdminModuleGrants;
};

export type AccessModel = {
  loading: boolean;
  error: string | null;
  admins: AdminAccessRow[];
  selectedId: string | null;
  select: (id: string | null) => void;
  selected: AdminAccessRow | null;
  draft: AccessDraft | null;
  dirty: boolean;
  saving: boolean;
  setRole: (role: string) => void;
  setGrant: (moduleId: AdminModuleId, level: AdminGrantLevel | null) => void;
  applyPreset: (grants: AdminModuleGrants) => void;
  clearGrants: () => void;
  save: () => Promise<{ ok: boolean; error?: string }>;
  reset: () => void;
  reload: () => void;
  /** Whether an address may hold a role under the current allow-list. */
  emailEligible: (email: string | null | undefined) => boolean;
  /** Allowed staff email domains returned by the access policy endpoint. */
  allowedDomains: readonly string[];

  /* Adding a teammate who holds no console role yet. */
  candidateQuery: string;
  setCandidateQuery: (query: string) => void;
  candidates: AdminCandidate[];
  searching: boolean;
  searchError: string | null;
  addAdmin: (profileId: string, role: string) => Promise<{ ok: boolean; error?: string }>;
};

/** A user who could be given console access but does not have any yet. */
export type AdminCandidate = {
  id: string;
  email: string;
  display_name: string;
  eligible: boolean;
};

function draftFrom(row: AdminAccessRow): AccessDraft {
  return { role: row.admin_role, grants: grantsOf(row) };
}

function sameGrants(a: AdminModuleGrants, b: AdminModuleGrants): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (a[key as AdminModuleId] !== b[key as AdminModuleId]) return false;
  }
  return true;
}

const EMPTY_ADMINS: AdminAccessRow[] = [];
const EMPTY_DOMAINS: string[] = [];

export function useAccessModel(): AccessModel {
  const identity = useAccountIdentity();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AccessDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [candidateQuery, setCandidateQuery] = useState('');
  const [candidates, setCandidates] = useState<AdminCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const policyQuery = useMemo(
    () =>
      accountQuery(
        ['admin', 'access-policy', reloadKey],
        async () => {
          const res = await fetchAccessPolicy();
          if (!res.ok) throw new Error(res.error);
          return {
            admins: res.data.admins,
            allowedDomains: normalizeAdminEmailDomains(res.data.allowed_domains),
          };
        },
        { staleTime: 0 },
      ),
    [reloadKey],
  );
  const policy = useAccountQuery(policyQuery);
  const admins = policy.data?.admins ?? EMPTY_ADMINS;
  const allowedDomains = policy.data?.allowedDomains ?? EMPTY_DOMAINS;
  const loading = policy.isFetching;
  const error = policy.error ? policy.error.message || 'Could not load admin access' : null;

  const selected = useMemo(
    () => admins.find((row) => row.id === selectedId) ?? null,
    [admins, selectedId],
  );

  // Re-seeds the draft when the selection moves, and when a save returns a
  // rewritten record — but never mid-edit, which would drop typed changes.
  const seededFor = useRef<string | null>(null);
  useEffect(() => {
    if (!selected) {
      seededFor.current = null;
      setDraft(null);
      return;
    }
    if (seededFor.current === selected.id) return;
    seededFor.current = selected.id;
    setDraft(draftFrom(selected));
  }, [selected]);

  const dirty = Boolean(
    selected &&
    draft &&
    (draft.role !== selected.admin_role || !sameGrants(draft.grants, grantsOf(selected))),
  );

  const setRole = useCallback((role: string) => {
    setDraft((previous) => {
      if (!previous) return previous;
      // Only `admin` reads the grid. Showing a role's ticks after switching to
      // owner or support would promise a scoping the server does not apply.
      return { role, grants: role === 'admin' ? previous.grants : {} };
    });
  }, []);

  const setGrant = useCallback((moduleId: AdminModuleId, level: AdminGrantLevel | null) => {
    setDraft((previous) => {
      if (!previous) return previous;
      const grants = { ...previous.grants };
      if (level === null) delete grants[moduleId];
      else grants[moduleId] = level;
      return { ...previous, grants };
    });
  }, []);

  const applyPreset = useCallback((grants: AdminModuleGrants) => {
    setDraft((previous) =>
      previous
        ? { ...previous, role: 'admin', grants: normalizeAdminModuleGrants(grants) }
        : previous,
    );
  }, []);

  const clearGrants = useCallback(() => {
    setDraft((previous) => (previous ? { ...previous, grants: {} } : previous));
  }, []);

  const reset = useCallback(() => {
    if (selected) setDraft(draftFrom(selected));
  }, [selected]);

  const latestDraftRef = useRef(draft);
  latestDraftRef.current = draft;
  const policyQueryRef = useRef(policyQuery);
  policyQueryRef.current = policyQuery;
  const savingRef = useRef(false);

  const save = useCallback(async () => {
    if (!selected || !draft || savingRef.current) {
      return {
        ok: false,
        error: savingRef.current ? 'Save already in progress' : 'Nothing selected',
      };
    }
    const savedDraft = draft;
    const targetId = selected.id;
    savingRef.current = true;
    setSaving(true);
    try {
      const res = await saveAdminAccess(targetId, draft.role, draft.grants);
      if (!res.ok) return { ok: false, error: res.error };
      // The server normalises role, grants and is_admin together, so the row is
      // replaced from the response rather than merged from the draft.
      const saved = res.data;
      const liveQuery = policyQueryRef.current;
      if (!saved.admin_role) {
        setAccountQueryData(identity, liveQuery, (previous) =>
          previous
            ? {
                ...previous,
                admins: previous.admins.filter((row) => row.id !== targetId),
              }
            : { admins: [], allowedDomains: [] },
        );
        setSelectedId((current) => (current === targetId ? null : current));
        if (seededFor.current === targetId) seededFor.current = null;
        if (liveQuery !== policyQuery) {
          void invalidateAccountQueries(['admin', 'access-policy']);
        }
        return { ok: true };
      }
      setAccountQueryData(identity, liveQuery, (previous) => {
        if (!previous) return { admins: [], allowedDomains: [] };
        return {
          ...previous,
          admins: previous.admins.map((row) =>
            row.id === targetId
              ? {
                  ...row,
                  admin_role: saved.admin_role ?? '',
                  admin_modules: normalizeAdminModuleGrants(saved.admin_modules) as Record<
                    string,
                    string
                  >,
                }
              : row,
          ),
        };
      });
      if (liveQuery !== policyQuery) {
        void invalidateAccountQueries(['admin', 'access-policy']);
      }
      if (seededFor.current === targetId && latestDraftRef.current === savedDraft) {
        seededFor.current = null;
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Could not save access' };
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [selected, draft, identity, policyQuery]);

  const emailEligible = useCallback(
    (email: string | null | undefined) => adminEmailAllowed(email, allowedDomains),
    [allowedDomains],
  );

  // Candidate search. Debounced, and the sequence guard means a slow early
  // query cannot land on top of the results for what is now in the box.
  const searchSeq = useRef(0);
  useEffect(() => {
    const query = candidateQuery.trim();
    const seq = ++searchSeq.current;
    if (query.length < 2) {
      setCandidates([]);
      setSearching(false);
      setSearchError(null);
      return undefined;
    }
    setSearching(true);
    setSearchError(null);
    const timer = setTimeout(() => {
      void listAdminUsers({ email: query, end: 8, is_admin: false })
        .then((res) => {
          if (seq !== searchSeq.current) return;
          setCandidates(
            res.rows.map((row) => ({
              id: row.id,
              email: row.email ?? '',
              display_name: row.display_name,
              eligible: emailEligible(row.email),
            })),
          );
        })
        .catch((err: unknown) => {
          if (seq !== searchSeq.current) return;
          setCandidates([]);
          setSearchError(err instanceof Error ? err.message : 'Could not search accounts');
        })
        .finally(() => {
          if (seq === searchSeq.current) setSearching(false);
        });
    }, 220);
    return () => clearTimeout(timer);
  }, [candidateQuery, emailEligible]);

  const addAdmin = useCallback(async (profileId: string, role: string) => {
    if (savingRef.current) return { ok: false, error: 'Save already in progress' };
    savingRef.current = true;
    setSaving(true);
    try {
      // A new admin starts with an empty grid on purpose: the role opens the
      // console, and the owner then ticks what it reaches. Granting anything
      // by default is how "least privilege" quietly stops being true.
      const res = await saveAdminAccess(profileId, role, {});
      if (!res.ok) return { ok: false, error: res.error };
      setCandidateQuery('');
      setCandidates([]);
      // Refetched rather than optimistically appended: the row needs the
      // server's normalised role and the account_ready flag, neither of which
      // the search result carries.
      setReloadKey((n) => n + 1);
      setSelectedId(profileId);
      seededFor.current = null;
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Could not grant access' };
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, []);

  const reload = useCallback(() => {
    seededFor.current = null;
    setReloadKey((n) => n + 1);
  }, []);

  return {
    loading,
    error,
    admins,
    selectedId,
    select: setSelectedId,
    selected,
    draft,
    dirty,
    saving,
    setRole,
    setGrant,
    applyPreset,
    clearGrants,
    save,
    reset,
    reload,
    emailEligible,
    allowedDomains,
    candidateQuery,
    setCandidateQuery,
    candidates,
    searching,
    searchError,
    addAdmin,
  };
}
