import type { ReactNode } from 'react';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { AdminDisclosure } from '@admin/shell/InfoPopover';
import { promoHeadline, type PromoCode } from './growthApi';
import { cyclesLabel, planLabel } from './growthForms';
import { dateTime, ratioLabel } from './growthUi';
import { promoShareUrl, redeemedLabel } from './promoCodesHelpers';

/** The sidebar body for one code: its terms, its numbers and record metadata. */
export function PromoDetailSections({
  code,
  redemptions,
}: {
  code: PromoCode;
  redemptions: ReactNode;
}) {
  const { stats } = code;
  return (
    <>
      <AdminDetailSection
        title="Offer"
        fields={[
          { label: 'Headline', value: promoHeadline(code.trial_days) },
          { label: 'Description', value: code.description, wide: true },
          { label: 'Trial', value: `${code.trial_days} days, card required` },
          { label: 'Plans', value: code.plan_ids.map(planLabel).join(', ') },
          { label: 'Cycles', value: cyclesLabel(code.intervals) },
          { label: 'Customers', value: code.new_customers_only ? 'New customers only' : 'Anyone' },
          {
            label: 'Per customer',
            value: `${code.per_customer_limit} use${code.per_customer_limit === 1 ? '' : 's'}`,
          },
          {
            label: 'Max redemptions',
            value:
              code.max_redemptions === null ? 'Unlimited' : code.max_redemptions.toLocaleString(),
          },
        ]}
      />
      <AdminDetailSection
        title="Window"
        fields={[
          { label: 'Starts', value: dateTime(code.starts_at) || 'Immediately' },
          { label: 'Ends', value: dateTime(code.expires_at) || 'Never' },
          { label: 'Active', value: code.active ? 'Yes' : 'No — switched off' },
          { label: 'Campaign', value: code.campaign },
        ]}
      />
      <AdminDetailSection
        title="Performance"
        fields={[
          { label: 'Redeemed', value: redeemedLabel(code) },
          { label: 'Trialing', value: stats.trialing.toLocaleString() },
          { label: 'Paid', value: stats.converted.toLocaleString() },
          { label: 'Canceled in trial', value: stats.canceled.toLocaleString() },
          { label: 'Checkouts open', value: stats.started.toLocaleString() },
          { label: 'Abandoned', value: stats.expired.toLocaleString() },
          { label: 'Trial → paid', value: ratioLabel(stats.conversion_rate) },
        ]}
      />
      {redemptions}
      <AdminDisclosure summary="Record details">
        <AdminDetailSection
          fields={[
            { label: 'Id', value: <span className="break-all font-mono">{code.id}</span> },
            {
              label: 'Share link',
              value: <span className="break-all">{promoShareUrl(code)}</span>,
              wide: true,
            },
            {
              label: 'Created',
              value: `${dateTime(code.created_at)}${code.created_by_email ? ` by ${code.created_by_email}` : ''}`,
            },
            { label: 'Updated', value: dateTime(code.updated_at) },
            { label: 'Archived', value: dateTime(code.archived_at) },
          ]}
        />
      </AdminDisclosure>
    </>
  );
}
