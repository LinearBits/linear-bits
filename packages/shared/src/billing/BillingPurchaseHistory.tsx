import { useEffect, useMemo, useState } from 'react';
import { fetchBillingPurchases } from './api';
import {
  billingBorder,
  billingButton,
  billingCard as sectionStyle,
  billingHeading,
} from './billingStyles';
import { downloadCsvFile, formatBillingDate as formatDate } from './billingHistoryDisplay';
import { safeExternalBillingUrl } from './helpers';
import { currencyExponent, formatMinorAmount, minorToMajor } from './money';
import type { BillingOffer } from './types';

function purchaseAmount(row: Record<string, unknown>): number | null {
  const raw = row.amount_cents ?? row.amountCents;
  const value = typeof raw === 'string' && /^-?\d+$/.test(raw.trim()) ? Number(raw) : raw;
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : null;
}

type History = {
  status: 'loading' | 'ready' | 'error';
  rows: Array<Record<string, unknown>>;
};

export function BillingPurchaseHistory({
  offersById,
}: {
  offersById: ReadonlyMap<string, BillingOffer>;
}) {
  const [history, setHistory] = useState<History>({ status: 'loading', rows: [] });
  const [attempt, setAttempt] = useState(0);
  const purchases = history.rows;
  const loadingPurchases = history.status === 'loading';
  const purchasesError = history.status === 'error';

  useEffect(() => {
    const controller = new AbortController();
    void fetchBillingPurchases(controller.signal).then(
      (rows) => {
        if (!controller.signal.aborted) setHistory({ status: 'ready', rows });
      },
      () => {
        if (!controller.signal.aborted) setHistory({ status: 'error', rows: [] });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const retryPurchases = () => {
    setHistory({ status: 'loading', rows: [] });
    setAttempt((value) => value + 1);
  };
  const [purchaseFilter, setPurchaseFilter] = useState<'all' | 'paid' | 'refunded'>('all');
  const filteredPurchases = useMemo(() => {
    if (purchaseFilter === 'all') return purchases;
    return purchases.filter((row) => {
      const status = String(row.status ?? '')
        .trim()
        .toLowerCase();
      return purchaseFilter === 'refunded'
        ? ['refunded', 'partially_refunded', 'fully_refunded'].includes(status)
        : ['completed', 'paid', 'succeeded'].includes(status);
    });
  }, [purchases, purchaseFilter]);

  return (
    <section aria-label="Purchase history" style={sectionStyle}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 8,
        }}
      >
        <h3 style={{ ...billingHeading, margin: 0 }}>Purchase history</h3>
        {purchases.length > 0 ? (
          <div
            role="group"
            aria-label="Purchase filters and export"
            style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}
          >
            {(['all', 'paid', 'refunded'] as const).map((statusFilter) => (
              <button
                tabIndex={0}
                key={statusFilter}
                type="button"
                aria-pressed={purchaseFilter === statusFilter}
                onClick={() => setPurchaseFilter(statusFilter)}
                style={{
                  ...billingButton(),
                  padding: '5px 10px',
                  fontSize: 12,
                  background:
                    purchaseFilter === statusFilter
                      ? 'var(--surface-2,rgba(148,163,184,0.16))'
                      : 'transparent',
                  borderColor:
                    purchaseFilter === statusFilter
                      ? 'var(--border,rgba(148,163,184,0.4))'
                      : 'transparent',
                  fontWeight: purchaseFilter === statusFilter ? 600 : 400,
                }}
              >
                {statusFilter === 'all' ? 'All' : statusFilter === 'paid' ? 'Paid' : 'Refunded'}
              </button>
            ))}
            <button
              tabIndex={0}
              type="button"
              data-testid="export-purchases-csv"
              disabled={filteredPurchases.length === 0}
              onClick={() =>
                downloadCsvFile(
                  'linearbits-purchases.csv',
                  ['Date', 'Offer', 'Amount', 'Currency', 'Status', 'Receipt URL'],
                  filteredPurchases.map((row) => {
                    const offerId = String(row.offer_id ?? row.offerId ?? '');
                    const offer = offersById.get(offerId);
                    const cents = purchaseAmount(row);
                    const currency = String(row.currency || row.currencyCode || 'usd');
                    return [
                      row.created_at ?? row.createdAt ?? '',
                      offer?.title ?? (offerId || 'Purchase'),
                      cents === null
                        ? ''
                        : minorToMajor(cents, currency).toFixed(currencyExponent(currency)),
                      currency.toUpperCase(),
                      row.status ?? '',
                      row.receipt_url ?? row.receiptUrl ?? row.hosted_invoice_url ?? '',
                    ];
                  }),
                )
              }
              style={billingButton(filteredPurchases.length === 0)}
            >
              Export CSV
            </button>
          </div>
        ) : null}
      </div>
      {loadingPurchases ? (
        <p role="status" style={{ margin: 0, fontSize: 13, opacity: 0.75 }}>
          Loading purchases…
        </p>
      ) : purchasesError ? (
        <p role="alert" style={{ opacity: 0.85 }}>
          Couldn’t load purchase history.{' '}
          <button tabIndex={0} type="button" style={billingButton()} onClick={retryPurchases}>
            Try again
          </button>
        </p>
      ) : filteredPurchases.length === 0 ? (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 10,
            paddingTop: 12,
            borderTop: billingBorder,
          }}
        >
          <p role="status" style={{ margin: 0, fontSize: 13, color: 'var(--text-2,inherit)' }}>
            {purchases.length === 0 ? 'No purchases yet.' : `No ${purchaseFilter} purchases.`}
          </p>
          {purchases.length > 0 ? (
            <button
              tabIndex={0}
              type="button"
              style={billingButton()}
              onClick={() => setPurchaseFilter('all')}
            >
              Show all purchases
            </button>
          ) : null}
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {filteredPurchases.map((row, i) => {
            const offerId = String(row.offer_id ?? row.offerId ?? '');
            const offer = offersById.get(offerId);
            const cents = purchaseAmount(row);
            // `||` (not `??`) so an empty-string / falsy currency still falls
            // back — an unknown code would throw RangeError in Intl.NumberFormat.
            const currency = String(row.currency || row.currencyCode || 'usd');
            const created = String(row.created_at ?? row.createdAt ?? '');
            const receiptUrl = safeExternalBillingUrl(
              row.receipt_url ?? row.receiptUrl ?? row.hosted_invoice_url ?? '',
            );
            return (
              <li
                key={String(row.id ?? i)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                  padding: '12px 0',
                  borderTop: billingBorder,
                }}
              >
                <div style={{ flex: '1 1 12rem', minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>
                    {offer?.title ?? (offerId || 'Purchase')}
                  </div>
                  <div
                    style={{
                      marginTop: 5,
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                      fontSize: 12,
                    }}
                  >
                    <span
                      style={{
                        border: billingBorder,
                        borderRadius: 5,
                        padding: '2px 6px',
                        color: 'var(--text-2,inherit)',
                      }}
                    >
                      {String(row.status ?? 'unknown')}
                    </span>
                    {created ? (
                      <span style={{ color: 'var(--text-2,inherit)' }}>
                        {formatDate(created) ?? created}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                  <span
                    translate="no"
                    style={{ fontWeight: 500, fontSize: 14, fontVariantNumeric: 'tabular-nums' }}
                  >
                    {cents === null ? 'Amount unavailable' : formatMinorAmount(cents, currency)}
                  </span>
                  {receiptUrl ? (
                    <a
                      style={{
                        ...billingButton(),
                        boxSizing: 'border-box',
                        textDecoration: 'none',
                      }}
                      href={receiptUrl}
                      aria-label={`Receipt for ${offer?.title || offerId || 'purchase'}${created ? ' on ' + (formatDate(created) ?? created) : ''}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Receipt
                    </a>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
