/**
 * `billing.grants` — the time-bounded exception an operator writes by hand,
 * and the ledger of the ones already live.
 *
 * The profile id is resolved to an account BEFORE Create is reachable. It used
 * to be enough for the field to be non-empty, so one wrong character in a UUID
 * wrote the entitlement to a stranger with nothing on screen naming them; the
 * confirm now says who is about to receive what.
 *
 * No draft-switch guard here, unlike the six catalog editors: nothing is being
 * edited in place, so there is no row whose unsaved state a switch could discard.
 * A half-filled form still registers the navigation warning.
 */
import { useEffect, useRef, useState } from 'react';
import { getAdminUser } from '@linearbits/shared/api/adminUsersApi';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { createAdminBillingGrant } from '@linearbits/shared/billing/adminApi';
import {
  Field,
  inputCls,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ReasonPicks } from '@admin/shell/forms/ReasonPicks';
import { GRANT_REASONS } from '@admin/shell/forms/readyReasons';
import { ConfirmDialog } from '@admin/shell/overlays';
import { InfoButton } from '@admin/shell/InfoPopover';
import { BillingGrantLifecycle } from './BillingGrantLifecycle';
import { getAdminUserBillingResult } from './billingUserApi';
import { CatalogSelect, Panel } from './billingCatalogEditorUi';
import { createOperatorIntentKey } from './operatorIntentKey';
import { describeUserLookupError } from './usersGrantNotice';
import { type BillingCatalogModel } from './useBillingCatalogModel';
import { isImeComposing } from '@/lib/utils/keyboard';

const MAX_METER_AMOUNT = 2_147_483_647;

const emptyGrantDraft = (entitlementKey = '') => ({
  profile_id: '',
  entitlement_key: entitlementKey,
  amount: '',
  content_ref_type: '',
  content_ref_id: '',
  reason: 'admin',
  expires_at: '',
});

export function GrantsPanel({ model }: { model: BillingCatalogModel }) {
  const { busy, entitlementOptions, entitlements, run } = model;
  const defaultEntitlementKey = entitlementOptions[0]?.value ?? '';
  const [grantDraft, setGrantDraft] = useState(() => emptyGrantDraft(defaultEntitlementKey));
  const [entitlementTouched, setEntitlementTouched] = useState(false);
  useEffect(() => {
    if (
      !entitlementTouched &&
      defaultEntitlementKey &&
      !grantDraft.entitlement_key &&
      !grantDraft.content_ref_type &&
      !grantDraft.content_ref_id
    ) {
      setGrantDraft((d) => ({ ...d, entitlement_key: defaultEntitlementKey }));
    }
  }, [
    defaultEntitlementKey,
    entitlementTouched,
    grantDraft.content_ref_id,
    grantDraft.content_ref_type,
    grantDraft.entitlement_key,
  ]);
  // Resolve the free-text profile id before Create is reachable so the confirm
  // names who is about to receive the entitlement.
  const [grantTarget, setGrantTarget] = useState<{ id: string; label: string } | null>(null);
  const [grantLookup, setGrantLookup] = useState<'idle' | 'loading'>('idle');
  const [grantLookupError, setGrantLookupError] = useState('');
  const [grantConfirmOpen, setGrantConfirmOpen] = useState(false);
  const [grantRevision, setGrantRevision] = useState(0);
  // One key per grant intent: a second confirm after a lost response reuses it,
  // so the server answers with the first grant instead of writing a second
  // grant and meter credit. Bound to account, target and amount — not to the
  // free-text reason, so rewording it before a retry still replays.
  const intentKey = useRef(createOperatorIntentKey());

  const baselineDraft = emptyGrantDraft(entitlementTouched ? '' : defaultEntitlementKey);
  const grantDirty = Object.entries(baselineDraft).some(
    ([field, value]) => grantDraft[field as keyof typeof grantDraft] !== value,
  );
  useUnsavedChangesWarning(grantDirty);

  // UUIDs are case-insensitive but the API answers in lower case, and both
  // lookups below require the echoed id to match: a pasted upper-case ID could
  // never resolve, so Create stayed disabled for a real account.
  const grantProfileId = grantDraft.profile_id.trim().toLowerCase();
  const grantTargetResolved = grantTarget !== null && grantTarget.id === grantProfileId;
  const grantEntitlement = entitlements.find((row) => row.key === grantDraft.entitlement_key);
  const grantAmount = Number(grantDraft.amount);
  const grantAmountValid =
    grantDraft.amount === ''
      ? grantEntitlement?.kind !== 'meter'
      : Number.isSafeInteger(grantAmount) && grantAmount > 0 && grantAmount <= MAX_METER_AMOUNT;
  // The grant ends at 23:59:59Z on the chosen day, and the server accepts any
  // date: a past one wrote a grant that was already over, and for a flag it
  // first revoked the account's live manual grant it "replaced".
  const todayUtc = new Date().toISOString().slice(0, 10);
  const grantExpiryPast = grantDraft.expires_at !== '' && grantDraft.expires_at < todayUtc;

  const lookupReq = useLatestRequest();
  const resolveGrantTarget = async () => {
    if (!grantProfileId) {
      setGrantTarget(null);
      setGrantLookupError('');
      return;
    }
    if (grantTargetResolved) return;
    // A slower earlier lookup must not overwrite the result for a newer ID.
    const request = lookupReq.begin();
    setGrantLookup('loading');
    setGrantLookupError('');
    try {
      const profile = await getAdminUser(grantProfileId);
      if (!lookupReq.isLatest(request)) return;
      if (!profile) {
        setGrantTarget(null);
        setGrantLookupError('No account with that profile ID.');
        return;
      }
      setGrantTarget({
        id: grantProfileId,
        label: profile.email || profile.display_name || profile.id,
      });
    } catch (err) {
      // The name lookup is the Accounts module's. An operator holding Revenue
      // without the Users grant is refused there, so confirm the exact ID
      // against the billing record instead — a route this panel's own grant
      // already covers. It proves the account exists; it cannot name it.
      const billing = await getAdminUserBillingResult(grantProfileId).catch(() => null);
      if (!lookupReq.isLatest(request)) return;
      if (billing?.ok) {
        setGrantTarget({
          id: grantProfileId,
          label: `the ${billing.data.plan_id} / ${billing.data.subscription_status} account with this ID (its name needs the Users grant)`,
        });
        return;
      }
      setGrantTarget(null);
      setGrantLookupError(
        billing?.status === 404
          ? 'No account with that profile ID.'
          : describeUserLookupError(err, 'Could not look up that profile ID.'),
      );
    } finally {
      if (lookupReq.isLatest(request)) setGrantLookup('idle');
    }
  };

  const grantSubject = grantDraft.entitlement_key.trim()
    ? `entitlement ${grantDraft.entitlement_key.trim()}`
    : `content ${grantDraft.content_ref_type.trim()} ${grantDraft.content_ref_id.trim()}`;
  const grantSummary = grantTarget
    ? `Gives ${grantTarget.label} (${grantTarget.id}) ${grantSubject}` +
      `${grantDraft.amount ? ` ×${grantDraft.amount}` : ''}` +
      `${grantDraft.expires_at ? `, expiring ${grantDraft.expires_at}` : ', with no expiry'}` +
      `. Reason: ${grantDraft.reason.trim() || 'none'}. It can be revoked later from Active grants.`
    : '';

  return (
    <>
      <Panel title="Manual grants">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold text-ink2">Grant one account an entitlement</p>
          <InfoButton
            label="About manual grants"
            align="end"
            info={{
              title: 'Manual grants',
              summary:
                'A time-bounded exception for one exact profile ID — an entitlement (or a content unlock) outside any plan.',
              points: [
                'The profile ID is resolved to an account before Create is reachable, and the confirm names who receives what.',
                'Meter entitlements take a whole amount; flags take none. Re-granting a flag replaces the prior manual grant.',
                'Active grants below lists every grant by source; Revoke takes a reason and reverses unused meter credit once.',
              ],
              note: 'Each create sends an Idempotency-Key bound to the account, entitlement and amount, so a retried confirm returns the first grant instead of writing a second. Needs Revenue manage.',
            }}
          />
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
          <Field
            label="Profile ID"
            {...(grantLookupError
              ? { error: grantLookupError }
              : {
                  hint: grantTargetResolved
                    ? `Grants to ${grantTarget?.label}`
                    : grantLookup === 'loading'
                      ? 'Looking up the account…'
                      : 'Press Enter or leave the field to confirm the account.',
                })}
          >
            <input
              className={inputCls}
              value={grantDraft.profile_id}
              onChange={(e) => {
                setGrantDraft((d) => ({ ...d, profile_id: e.target.value }));
                setGrantLookupError('');
              }}
              onBlur={() => void resolveGrantTarget()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isImeComposing(e)) {
                  e.preventDefault();
                  void resolveGrantTarget();
                }
              }}
            />
          </Field>
          <Field label="Entitlement key">
            <CatalogSelect
              value={grantDraft.entitlement_key}
              options={entitlementOptions}
              blankLabel="None"
              onChange={(entitlement_key) => {
                setEntitlementTouched(true);
                setGrantDraft((d) => ({
                  ...d,
                  entitlement_key,
                  content_ref_type: '',
                  content_ref_id: '',
                  amount:
                    entitlements.find((row) => row.key === entitlement_key)?.kind === 'meter'
                      ? d.amount
                      : '',
                }));
              }}
            />
          </Field>
          <Field
            label="Amount"
            hint={
              grantEntitlement?.kind === 'meter'
                ? 'Enter a whole amount from 1 to 2,147,483,647.'
                : 'Only meter entitlements accept an amount.'
            }
          >
            <input
              className={inputCls}
              type="number"
              step={1}
              min={1}
              max={MAX_METER_AMOUNT}
              value={grantDraft.amount}
              disabled={grantEntitlement?.kind !== 'meter'}
              onChange={(e) => setGrantDraft((d) => ({ ...d, amount: e.target.value }))}
            />
          </Field>
          <Field label="Content reference type">
            <input
              className={inputCls}
              value={grantDraft.content_ref_type}
              onChange={(e) =>
                setGrantDraft((draft) => ({
                  ...draft,
                  entitlement_key: '',
                  amount: '',
                  content_ref_type: e.target.value,
                }))
              }
            />
          </Field>
          <Field label="Content reference ID">
            <input
              className={inputCls}
              value={grantDraft.content_ref_id}
              onChange={(e) =>
                setGrantDraft((draft) => ({
                  ...draft,
                  entitlement_key: '',
                  amount: '',
                  content_ref_id: e.target.value,
                }))
              }
            />
          </Field>
          <Field label="Reason">
            <input
              className={inputCls}
              value={grantDraft.reason}
              placeholder="Access was missing after a confirmed payment."
              onChange={(e) => setGrantDraft((d) => ({ ...d, reason: e.target.value }))}
            />
          </Field>
          <ReasonPicks
            className="col-span-full"
            reasons={GRANT_REASONS}
            value={grantDraft.reason}
            onPick={(reason) => setGrantDraft((d) => ({ ...d, reason }))}
          />
          <Field
            label="Expires (optional)"
            {...(grantExpiryPast ? { error: 'Choose today or a later date (UTC).' } : {})}
          >
            <input
              className={inputCls}
              type="date"
              min={todayUtc}
              value={grantDraft.expires_at}
              onChange={(e) => setGrantDraft((d) => ({ ...d, expires_at: e.target.value }))}
            />
          </Field>
        </div>
        <button
          tabIndex={0}
          type="button"
          className={primaryBtnCls}
          disabled={
            busy ||
            grantLookup === 'loading' ||
            // Resolved, not merely non-empty: one wrong character in a UUID
            // used to write the entitlement to a stranger with nothing on
            // screen naming them.
            !grantTargetResolved ||
            !grantDraft.reason.trim() ||
            (!grantDraft.entitlement_key.trim() &&
              !(grantDraft.content_ref_type.trim() && grantDraft.content_ref_id.trim())) ||
            !grantAmountValid ||
            grantExpiryPast
          }
          onClick={() => setGrantConfirmOpen(true)}
        >
          Create grant
        </button>
        <BillingGrantLifecycle refreshKey={grantRevision} />
      </Panel>
      <ConfirmDialog
        open={grantConfirmOpen}
        onClose={() => setGrantConfirmOpen(false)}
        title="Create this grant?"
        description={grantSummary}
        confirmLabel="Create grant"
        onConfirm={async () => {
          const key = intentKey.current.for(
            JSON.stringify([
              grantProfileId,
              grantDraft.entitlement_key.trim(),
              grantDraft.content_ref_type.trim(),
              grantDraft.content_ref_id.trim(),
              grantDraft.amount ? grantAmount : null,
              grantDraft.expires_at,
            ]),
          );
          const res = await run(
            () =>
              createAdminBillingGrant(
                {
                  profile_id: grantProfileId,
                  ...(grantDraft.entitlement_key
                    ? { entitlement_key: grantDraft.entitlement_key }
                    : {}),
                  ...(grantDraft.content_ref_type
                    ? { content_ref_type: grantDraft.content_ref_type }
                    : {}),
                  ...(grantDraft.content_ref_id
                    ? { content_ref_id: grantDraft.content_ref_id }
                    : {}),
                  ...(grantDraft.amount ? { amount: grantAmount } : {}),
                  reason: grantDraft.reason,
                  ...(grantDraft.expires_at
                    ? { expires_at: `${grantDraft.expires_at}T23:59:59Z` }
                    : {}),
                },
                key,
              ),
            'Grant created.',
            'Could not create grant.',
          );
          // run() has already toasted the reason; throwing keeps the dialog
          // open instead of closing it as though the grant had been made.
          if (!res.ok) throw new Error('Could not create grant.');
          intentKey.current.settle();
          setEntitlementTouched(false);
          setGrantDraft(emptyGrantDraft(defaultEntitlementKey));
          setGrantTarget(null);
          setGrantLookupError('');
          setGrantRevision((revision) => revision + 1);
        }}
      />
    </>
  );
}
