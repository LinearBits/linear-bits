import { DownloadIcon, PlusIcon } from 'lucide-react';
import { btnCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { PROMO_STATUSES, type PromoStatusFilter } from './growthApi';
import { PROMO_STATUS_META } from './growthUi';
import { parsePromoStatus } from './promoCodesHelpers';

export function PromoCodesToolbar({
  queryDraft,
  status,
  exporting,
  codesCount,
  onQueryDraftChange,
  onSearch,
  onStatusChange,
  onExport,
  onCreate,
}: {
  queryDraft: string;
  status: PromoStatusFilter;
  exporting: boolean;
  codesCount: number;
  onQueryDraftChange: (value: string) => void;
  onSearch: () => void;
  onStatusChange: (status: PromoStatusFilter) => void;
  onExport: () => void;
  onCreate: () => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-1.5">
      <form
        className="flex min-w-0 flex-1 items-end gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          onSearch();
        }}
      >
        <Field label="Search codes" className="min-w-0 flex-1">
          <input
            className={inputCls}
            type="search"
            value={queryDraft}
            onChange={(event) => onQueryDraftChange(event.target.value)}
            placeholder="Code, description or campaign"
          />
        </Field>
        <button tabIndex={0} type="submit" className={btnCls}>
          Search
        </button>
      </form>
      <Field label="Status">
        <select
          className={inputCls}
          value={status}
          onChange={(event) => onStatusChange(parsePromoStatus(event.target.value))}
        >
          <option value="all">All codes</option>
          {PROMO_STATUSES.map((id) => (
            <option key={id} value={id}>
              {PROMO_STATUS_META[id].label}
            </option>
          ))}
        </select>
      </Field>
      <button
        tabIndex={0}
        type="button"
        className={btnCls}
        disabled={exporting || codesCount === 0}
        onClick={onExport}
        aria-label="Export promo codes CSV"
      >
        <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" /> CSV
      </button>
      <button tabIndex={0} type="button" className={primaryBtnCls} onClick={onCreate}>
        <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> New promo code
      </button>
    </div>
  );
}
