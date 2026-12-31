/**
 * The billing catalog every editor in this module reads, and the plumbing the
 * seven of them share: one fetch, one mutation runner, one dirty-draft confirm,
 * and one Cmd/Ctrl+S.
 *
 * WHY ONE MODEL FOR SEVEN PANELS
 *
 * Services, entitlements, plans, offers, grant rules, paywalls and manual
 * grants are seven editors over ONE document. A save in any of them re-reads the
 * whole catalog, because the server derives rows across the tables — a grant
 * rule decides a plan's feature list — so a panel that owned its own fetch would
 * show a plan whose features contradict the rule the operator just wrote. The
 * drafts, though, are per panel: each one is a form over one row of one table,
 * and hoisting them into a single 27-slot state bag is what made this module
 * unreadable.
 *
 * WHAT THE PANELS HAND BACK
 *
 * Each panel reports its own dirtiness and its own save through
 * {@link useCatalogSection}, for two things this module cannot do per panel:
 * the console bar's "Unsaved changes" flag, and Cmd/Ctrl+S — which must save the
 * section the operator is actually typing in, not a module-wide "save" that
 * would pick whichever editor happened to be first.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type AdminBillingCatalog,
  type BillingGrantRule,
  type BillingOffer,
  type BillingPaywall,
  type BillingPlan,
  type BillingService,
  type EntitlementDef,
} from '@linearbits/shared/billing/types';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useAdminSaveShortcut, useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { mutationErrorMessage, type MutationResult } from '@admin/lib/mutationResult';
import { useToast } from '@admin/shell/ToastProvider';
import {
  fetchAdminBillingCatalogResult,
  invalidateSharedAdminBillingCatalog,
} from './billingCatalogApi';
import { type CatalogDraftKind } from './billingCatalogDrafts';

/** A mutation's outcome, plus the catalog the post-write reload returned. */
type CatalogMutation =
  { ok: true; data: unknown; catalog: AdminBillingCatalog | null } | { ok: false };

/** What a panel reports about itself, so the module can flag and save it. */
type CatalogSection = {
  dirty: boolean;
  /** Whether the draft could be saved right now — Cmd/Ctrl+S obeys it. */
  valid: boolean;
  save: () => void;
};

/** POST grant-rules and PUT paywalls both answer with the row's key. */
export function createdRowId(data: unknown): number | null {
  const id = (data as { id?: unknown } | null)?.id;
  return typeof id === 'number' ? id : null;
}

/** A draft switch waiting on the operator, held so the confirm can apply it. */
type PendingDraftSwitch = { kind: CatalogDraftKind; action: () => void };

export type BillingCatalogModel = ReturnType<typeof useBillingCatalogModel>;

export function useBillingCatalogModel() {
  const runtime = useAppRuntime();
  const [catalog, setCatalog] = useState<AdminBillingCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [focusedKind, setFocusedKind] = useState('');
  const [dirtyKinds, setDirtyKinds] = useState<Record<string, boolean>>({});
  const [pendingDraftSwitch, setPendingDraftSwitch] = useState<PendingDraftSwitch | null>(null);
  const { toast } = useToast();

  /**
   * A post-mutation reload keeps all seven panels rendered — blanking them to
   * "Loading catalog…" after a one-row save cost the operator their place in
   * every other list. Only the first read, and a retry after it failed, is
   * allowed to replace the panels.
   *
   * Reloads overlap (two quick saves, a Retry during a refresh), so only the
   * latest one may write: an older read answering last painted a catalog from
   * before the operator's most recent save. A superseded reload returns null.
   */
  const latestLoad = useLatestRequest();
  const reload = useCallback(
    async (mode: 'initial' | 'refresh' = 'initial') => {
      const request = latestLoad.begin();
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);
      setError('');
      try {
        const res = await fetchAdminBillingCatalogResult();
        if (!latestLoad.isLatest(request)) return null;
        if (!res.ok) {
          setError(mutationErrorMessage(res, 'Could not load billing catalog.'));
          if (mode === 'initial') setCatalog(null);
          return null;
        }
        setCatalog(res.data);
        return res.data;
      } catch (err) {
        if (!latestLoad.isLatest(request)) return null;
        if (mode === 'initial') setCatalog(null);
        setError(err instanceof Error ? err.message : 'Could not load billing catalog.');
        return null;
      } finally {
        // The latest reload clears both flags, whichever mode set them.
        if (latestLoad.isLatest(request)) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [latestLoad],
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  /**
   * `failureMsg` is only the fallback: every mutation returns the full result,
   * so the server's own message (a 403, a rejected id) is what an operator
   * actually reads. `error` stays reserved for a failed catalog load.
   *
   * The result is handed back rather than a bare boolean because the create
   * routes answer `{ ok, id }` and the caller selects the row it just made.
   */
  const run = useCallback(
    async (
      action: () => Promise<MutationResult<unknown>>,
      okMsg: string,
      failureMsg: string,
    ): Promise<CatalogMutation> => {
      if (busyRef.current) return { ok: false };
      busyRef.current = true;
      setBusy(true);
      try {
        const res = await action();
        if (!res.ok) {
          toast(mutationErrorMessage(res, failureMsg), 'bad');
          return { ok: false };
        }
        invalidateSharedAdminBillingCatalog(runtime);
        toast(okMsg, 'good');
        const refreshedCatalog = await reload('refresh');
        return { ok: true, data: res.data, catalog: refreshedCatalog };
      } catch (err) {
        toast(err instanceof Error ? err.message : failureMsg, 'bad');
        return { ok: false };
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [reload, runtime, toast],
  );

  /**
   * Fold a saved row into the catalog on screen without waiting for the reload.
   *
   * The refresh is already in flight when a panel calls this; merging anyway is
   * what keeps the row the operator just saved from flickering back to its
   * pre-save values for a round-trip.
   */
  const patchCatalog = useCallback(
    (update: (current: AdminBillingCatalog) => AdminBillingCatalog) => {
      setCatalog((current) => (current ? update(current) : current));
    },
    [],
  );

  // Read through these, never through `catalog.x`: every list is a Go slice, and
  // a nil slice marshals as `null` rather than `[]` on an empty table.
  const services: BillingService[] = catalog?.services ?? [];
  const entitlements: EntitlementDef[] = catalog?.entitlements ?? [];
  const plans: BillingPlan[] = catalog?.plans ?? [];
  const offers: BillingOffer[] = catalog?.offers ?? [];
  const planPrices = catalog?.plan_prices ?? [];
  const grantRules: BillingGrantRule[] = catalog?.grant_rules ?? [];
  const paywalls: BillingPaywall[] = catalog?.paywalls ?? [];

  // Active rows only: a rule or paywall pointing at a deactivated entitlement
  // or offer can never be satisfied.
  const entitlementOptions = entitlements
    .filter((row) => row.active !== false)
    .map((row) => ({
      value: row.key,
      label: row.display_name ? `${row.key} — ${row.display_name}` : row.key,
    }));
  const offerOptions = offers
    .filter((row) => row.active !== false)
    .map((row) => ({ value: row.id, label: row.title ? `${row.id} — ${row.title}` : row.id }));
  const serviceOptions = services
    .filter((row) => row.active !== false)
    .map((row) => ({ value: row.id, label: row.name ? `${row.id} — ${row.name}` : row.id }));

  /**
   * Panels report themselves here on every render.
   *
   * The handlers go in a ref and the dirty flag in state, deliberately: the
   * `save` closure is rebuilt every render, so storing it in state would loop,
   * while the flag has to re-render the console bar. The state write bails out
   * when the flag has not moved, which is what makes reporting on every render
   * free.
   */
  const sectionsRef = useRef(new Map<string, { valid: boolean; save: () => void }>());
  const reportSection = useCallback((kind: string, section: CatalogSection | null) => {
    if (!section) {
      sectionsRef.current.delete(kind);
      setDirtyKinds((current) => (current[kind] ? { ...current, [kind]: false } : current));
      return;
    }
    sectionsRef.current.set(kind, { valid: section.valid, save: section.save });
    setDirtyKinds((current) =>
      current[kind] === section.dirty ? current : { ...current, [kind]: section.dirty },
    );
  }, []);

  const anyDirty = useMemo(() => Object.values(dirtyKinds).some(Boolean), [dirtyKinds]);

  // Cmd/Ctrl+S saves the section the operator is actually in — seven editors
  // share one canvas, so a single module-wide save would pick the wrong one.
  // Read off the ref at press time rather than captured: the focused section
  // moves between presses, and its `save` closure is a new function on every
  // render of that panel.
  const saveFocusedSection = useCallback(() => {
    if (busy) return;
    const section = sectionsRef.current.get(focusedKind);
    if (section?.valid) section.save();
  }, [busy, focusedKind]);
  useAdminSaveShortcut(saveFocusedSection, anyDirty);

  /**
   * Run `action` unless it would throw away the panel's unsaved draft, in which
   * case hold it for the confirm.
   *
   * `dirty` is passed in rather than read from `dirtyKinds`: the panel knows its
   * own draft synchronously, while its report arrives an effect later — and a
   * guard that is one render stale is a guard that misses the click right after
   * the keystroke.
   */
  const requestDraftSwitch = useCallback(
    (kind: CatalogDraftKind, dirty: boolean, action: () => void) => {
      if (!dirty) {
        action();
        return;
      }
      setPendingDraftSwitch({ kind, action });
    },
    [],
  );

  const cancelDraftSwitch = useCallback(() => setPendingDraftSwitch(null), []);

  const confirmDraftSwitch = useCallback(() => {
    const pending = pendingDraftSwitch;
    if (!pending) return;
    setPendingDraftSwitch(null);
    pending.action();
  }, [pendingDraftSwitch]);

  return {
    catalog,
    loading,
    refreshing,
    error,
    busy,
    reload,
    run,
    patchCatalog,

    services,
    entitlements,
    plans,
    offers,
    planPrices,
    grantRules,
    paywalls,
    entitlementOptions,
    offerOptions,
    serviceOptions,

    anyDirty,
    reportSection,
    setFocusedKind,

    pendingDraftSwitch,
    requestDraftSwitch,
    cancelDraftSwitch,
    confirmDraftSwitch,
  };
}

/**
 * Registers one panel's draft with the module: its dirtiness for the console
 * bar and the navigation guard, and its save for Cmd/Ctrl+S.
 *
 * The unsaved-changes registration happens from inside the panel body, which is
 * what scopes it to that panel's channel — so the console's layout confirm can
 * name the section whose draft hiding it would discard. It used to be one
 * module-level registration above the panel tree, which the console attributes
 * to no channel at all: collapsing an editor mid-edit asked nothing.
 *
 * The unmount report is the half that is easy to miss. A panel the operator
 * unplugs (or collapses) takes its draft with it, so leaving its dirty flag
 * behind would keep the module flagged as unsaved with nothing on screen that
 * could be saved.
 */
export function useCatalogSection(
  model: Pick<BillingCatalogModel, 'reportSection'>,
  kind: CatalogDraftKind,
  section: CatalogSection,
): void {
  const { reportSection } = model;
  const { dirty, valid, save } = section;
  useUnsavedChangesWarning(dirty);
  useEffect(() => {
    reportSection(kind, { dirty, valid, save });
  }, [reportSection, kind, dirty, valid, save]);
  useEffect(() => () => reportSection(kind, null), [reportSection, kind]);
}
