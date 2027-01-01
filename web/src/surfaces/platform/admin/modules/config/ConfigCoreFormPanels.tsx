import { AlertTriangleIcon, RefreshCwIcon } from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, Field, inputCls } from '@admin/shell/forms/adminFormUi';
import {
  BANNER_ID_MAX,
  BANNER_MESSAGE_MAX,
  BANNER_TONES,
  LEGAL_VERSION_MAX,
  MAINTENANCE_FALLBACK_MESSAGE,
  MAINTENANCE_MESSAGE_MAX,
  URL_MAX,
  parseBannerTone,
  type AnnouncementBannerTone,
} from './configWorkbenchModel';
import { AnnouncementBannerPreview } from './ConfigWorkbenchPanels';

export function LayoutConfigPanel({
  heroSlug,
  pageSlugs,
  slugValid,
  slugsChecked,
  pagesLoading,
  pagesError,
  saving,
  readOnly,
  canSave,
  onHeroSlugChange,
  onRetryPages,
  onSubmit,
}: {
  heroSlug: string;
  pageSlugs: string[];
  slugValid: boolean;
  slugsChecked: boolean;
  pagesLoading: boolean;
  pagesError: string;
  saving: boolean;
  readOnly: boolean;
  canSave: boolean;
  onHeroSlugChange: (value: string) => void;
  onRetryPages: () => void;
  onSubmit: () => void;
}) {
  return (
    <form
      aria-label="Layout configuration"
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <Field
        label="Home hero page slug"
        {...(slugValid
          ? slugsChecked
            ? {}
            : {
                hint: pagesError
                  ? `Page list unavailable (${pagesError}) — the slug cannot be verified.`
                  : 'Checking published pages…',
              }
          : { error: `No published/admin page with slug “${heroSlug}”.` })}
      >
        <input
          className={inputCls}
          name="homeHeroPageSlug"
          value={heroSlug}
          onChange={(e) => onHeroSlugChange(e.target.value)}
          disabled={saving || readOnly}
          placeholder="help"
          list="admin-page-slugs"
        />
        <datalist id="admin-page-slugs">
          {pageSlugs.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </Field>
      {pagesError ? (
        <button
          tabIndex={pagesLoading ? -1 : 0}
          type="button"
          className={btnCls}
          disabled={pagesLoading}
          onClick={onRetryPages}
        >
          <RefreshCwIcon className="h-3 w-3" aria-hidden="true" /> Retry page list
        </button>
      ) : null}
      {slugValid ? null : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            tabIndex={saving || readOnly ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={saving || readOnly}
            onClick={() => onHeroSlugChange('')}
          >
            Clear hero slug
          </button>
          <p className="text-[11px] text-ink3">Left out of the save until it resolves.</p>
        </div>
      )}
      <button tabIndex={!canSave ? -1 : 0} type="submit" className="sr-only" disabled={!canSave}>
        Submit layout configuration
      </button>
    </form>
  );
}

export function MaintenanceConfigPanel({
  maintenanceEnabled,
  maintenanceMessage,
  saving,
  readOnly,
  canSave,
  onEnabledChange,
  onMessageChange,
  onSubmit,
}: {
  maintenanceEnabled: boolean;
  maintenanceMessage: string;
  saving: boolean;
  readOnly: boolean;
  canSave: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onMessageChange: (message: string) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      aria-label="Maintenance configuration"
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <fieldset className="space-y-2" disabled={saving || readOnly}>
        <legend className="sr-only">Maintenance banner controls</legend>
        <label className="flex min-h-8 max-w-xl cursor-pointer items-center justify-between gap-4 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-3 py-2">
          <span>
            <span className="block text-xs font-semibold text-ink">Show maintenance banner</span>
            <span id="maintenance-toggle-help" className="block text-xs text-ink3">
              Displays a site-wide notice to every learner.
            </span>
          </span>
          <span className="relative inline-flex h-5 w-9 shrink-0 items-center">
            <input
              type="checkbox"
              role="switch"
              className="peer sr-only"
              aria-label="Show maintenance banner"
              aria-describedby="maintenance-toggle-help maintenance-toggle-state"
              checked={maintenanceEnabled}
              onChange={(e) => onEnabledChange(e.target.checked)}
              disabled={saving || readOnly}
            />
            <span
              aria-hidden="true"
              className="h-5 w-9 rounded-full border border-edge bg-panel2 transition-colors peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] peer-disabled:opacity-50"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute start-0.5 size-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-4 rtl:peer-checked:-translate-x-4"
            />
          </span>
        </label>
        <p id="maintenance-toggle-state" className="sr-only" aria-live="polite">
          Maintenance banner {maintenanceEnabled ? 'enabled' : 'disabled'}.
        </p>
        <Field label="Message" hint={`${maintenanceMessage.length}/${MAINTENANCE_MESSAGE_MAX}`}>
          <textarea
            className={inputCls}
            name="maintenanceMessage"
            rows={3}
            maxLength={MAINTENANCE_MESSAGE_MAX}
            value={maintenanceMessage}
            onChange={(e) => onMessageChange(e.target.value)}
            disabled={saving || readOnly}
            placeholder="We are performing scheduled maintenance…"
          />
        </Field>
      </fieldset>
      {maintenanceEnabled ? (
        <div className="space-y-1">
          <p className={consoleChrome.metaLabel}>Learner banner</p>
          {/* Same shape as MaintenanceNotice: centered single line with the
              warning glyph, so a long or multi-line message previews truthfully. */}
          <div className="flex items-center justify-center gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-3 py-1.5 text-center text-xs text-warn">
            <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-pre-line">
              {maintenanceMessage.trim() || MAINTENANCE_FALLBACK_MESSAGE}
            </span>
          </div>
        </div>
      ) : null}
      <button tabIndex={!canSave ? -1 : 0} type="submit" className="sr-only" disabled={!canSave}>
        Submit maintenance configuration
      </button>
    </form>
  );
}

export function LegalTermsConfigPanel({
  legalVersion,
  legalUrl,
  legalEffectiveAt,
  legalError,
  saving,
  readOnly,
  canSave,
  onVersionChange,
  onUrlChange,
  onEffectiveAtChange,
  onSubmit,
}: {
  legalVersion: string;
  legalUrl: string;
  legalEffectiveAt: string;
  legalError: string | null;
  saving: boolean;
  readOnly: boolean;
  canSave: boolean;
  onVersionChange: (value: string) => void;
  onUrlChange: (value: string) => void;
  onEffectiveAtChange: (value: string) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      aria-label="Legal terms configuration"
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <p className="text-[11px] text-ink3">
        A new version re-prompts every member to accept the terms. Keep it in step with the
        published document.
      </p>
      <fieldset className="space-y-2" disabled={saving || readOnly}>
        <legend className="sr-only">Legal terms controls</legend>
        <Field label="Version" required {...(legalError ? { error: legalError } : {})}>
          <input
            className={inputCls}
            name="legalTermsVersion"
            value={legalVersion}
            maxLength={LEGAL_VERSION_MAX}
            onChange={(e) => onVersionChange(e.target.value)}
            disabled={saving || readOnly}
            placeholder="2026-10"
          />
        </Field>
        <Field label="Terms URL">
          <input
            className={inputCls}
            name="legalTermsUrl"
            type="text"
            inputMode="url"
            value={legalUrl}
            maxLength={URL_MAX}
            onChange={(e) => onUrlChange(e.target.value)}
            disabled={saving || readOnly}
            placeholder="https://example.com/terms or /terms"
          />
        </Field>
        <Field label="Effective at" hint="Saved in UTC (RFC 3339).">
          <input
            className={inputCls}
            name="legalTermsEffectiveAt"
            type="datetime-local"
            value={legalEffectiveAt}
            onChange={(e) => onEffectiveAtChange(e.target.value)}
            disabled={saving || readOnly}
          />
        </Field>
      </fieldset>
      <button tabIndex={!canSave ? -1 : 0} type="submit" className="sr-only" disabled={!canSave}>
        Submit legal terms configuration
      </button>
    </form>
  );
}

export function AnnouncementBannerConfigPanel({
  bannerEnabled,
  bannerId,
  bannerMessage,
  bannerHref,
  bannerTone,
  bannerDismissible,
  bannerError,
  saving,
  readOnly,
  canSave,
  onEnabledChange,
  onMessageChange,
  onIdChange,
  onHrefChange,
  onToneChange,
  onDismissibleChange,
  onSubmit,
}: {
  bannerEnabled: boolean;
  bannerId: string;
  bannerMessage: string;
  bannerHref: string;
  bannerTone: AnnouncementBannerTone;
  bannerDismissible: boolean;
  bannerError: string | null;
  saving: boolean;
  readOnly: boolean;
  canSave: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onMessageChange: (message: string) => void;
  onIdChange: (id: string) => void;
  onHrefChange: (href: string) => void;
  onToneChange: (tone: AnnouncementBannerTone) => void;
  onDismissibleChange: (dismissible: boolean) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      aria-label="Announcement banner configuration"
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <fieldset className="space-y-2" disabled={saving || readOnly}>
        <legend className="sr-only">Announcement banner controls</legend>
        <label className="flex min-h-8 max-w-xl cursor-pointer items-center justify-between gap-4 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-3 py-2">
          <span>
            <span className="block text-xs font-semibold text-ink">Show announcement banner</span>
            <span id="banner-toggle-help" className="block text-xs text-ink3">
              A site-wide note every learner sees until they dismiss it.
            </span>
          </span>
          <span className="relative inline-flex h-5 w-9 shrink-0 items-center">
            <input
              type="checkbox"
              role="switch"
              className="peer sr-only"
              aria-label="Show announcement banner"
              aria-describedby="banner-toggle-help"
              checked={bannerEnabled}
              onChange={(e) => onEnabledChange(e.target.checked)}
              disabled={saving || readOnly}
            />
            <span
              aria-hidden="true"
              className="h-5 w-9 rounded-full border border-edge bg-panel2 transition-colors peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] peer-disabled:opacity-50"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute start-0.5 size-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-4 rtl:peer-checked:-translate-x-4"
            />
          </span>
        </label>
        <Field
          label="Banner message"
          required={bannerEnabled}
          hint={`${bannerMessage.length}/${BANNER_MESSAGE_MAX}`}
          {...(bannerError ? { error: bannerError } : {})}
        >
          <textarea
            className={inputCls}
            name="announcementMessage"
            rows={3}
            value={bannerMessage}
            maxLength={BANNER_MESSAGE_MAX}
            onChange={(e) => onMessageChange(e.target.value)}
            disabled={saving || readOnly}
            placeholder="New: the Graphs course is live."
          />
        </Field>
        <Field
          label="Banner id"
          hint="Generated from the message; a new id shows the banner again to learners who dismissed the old one."
        >
          <input
            className={inputCls}
            name="announcementId"
            value={bannerId}
            maxLength={BANNER_ID_MAX}
            onChange={(e) => onIdChange(e.target.value)}
            disabled={saving || readOnly}
            placeholder="e.g. graphs-course-live-20261022-0900"
          />
        </Field>
        <Field label="Link (optional)">
          <input
            className={inputCls}
            name="announcementHref"
            value={bannerHref}
            maxLength={URL_MAX}
            onChange={(e) => onHrefChange(e.target.value)}
            disabled={saving || readOnly}
            placeholder="/learn/courses/graphs"
          />
        </Field>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <Field label="Tone">
            <select
              className={inputCls}
              name="announcementTone"
              value={bannerTone}
              onChange={(e) => onToneChange(parseBannerTone(e.target.value))}
              disabled={saving || readOnly}
            >
              {BANNER_TONES.map((tone) => (
                <option key={tone} value={tone}>
                  {tone}
                </option>
              ))}
            </select>
          </Field>
          <label className="flex min-h-8 items-center gap-2 pb-1.5 text-xs text-ink2">
            <input
              type="checkbox"
              checked={bannerDismissible}
              onChange={(e) => onDismissibleChange(e.target.checked)}
              disabled={saving || readOnly}
            />
            Dismissible
          </label>
        </div>
      </fieldset>
      <AnnouncementBannerPreview
        message={bannerMessage}
        href={bannerHref}
        tone={bannerTone}
        dismissible={bannerDismissible}
        enabled={bannerEnabled}
      />
      <button tabIndex={!canSave ? -1 : 0} type="submit" className="sr-only" disabled={!canSave}>
        Submit announcement banner configuration
      </button>
    </form>
  );
}
