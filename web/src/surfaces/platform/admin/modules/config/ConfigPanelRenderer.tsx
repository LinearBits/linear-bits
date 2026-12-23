import type { ReactNode } from 'react';
import { ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import type { AdminFeatureFlagSnapshot } from '@admin/modules/flags/featureFlagsApi';
import { DailyReportSettingsPanel } from './DailyReportSettingsPanel';
import { BrandConfigPanel, RuntimeLimitsPanel } from './ConfigBrandAndLimitsPanels';
import {
  AnnouncementBannerConfigPanel,
  LayoutConfigPanel,
  LegalTermsConfigPanel,
  MaintenanceConfigPanel,
} from './ConfigCoreFormPanels';
import {
  ConfigPreviewPanel,
  FlagsSummaryPanel,
  JobsSettingsPanel,
  SolutionLanguagesPanel,
} from './ConfigFeatureAndPreviewPanels';
import type { AnnouncementBannerTone, ConfigChange, RuntimeLimitDef } from './configWorkbenchModel';

export interface ConfigPanelRenderProps {
  kind: string;
  loading: boolean;
  loadError: string;
  reloadAll: () => void;
  canViewFlags: boolean;
  flagSnapshot: AdminFeatureFlagSnapshot | null;
  flagsLoading: boolean;
  flagLoadError: string;
  onRetryFlags: () => void;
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
  maintenanceEnabled: boolean;
  maintenanceMessage: string;
  onMaintenanceEnabledChange: (value: boolean) => void;
  onMaintenanceMessageChange: (value: string) => void;
  legalVersion: string;
  legalUrl: string;
  legalEffectiveAt: string;
  legalError: string;
  onLegalVersionChange: (value: string) => void;
  onLegalUrlChange: (value: string) => void;
  onLegalEffectiveAtChange: (value: string) => void;
  bannerEnabled: boolean;
  bannerId: string;
  bannerMessage: string;
  bannerHref: string;
  bannerTone: AnnouncementBannerTone;
  bannerDismissible: boolean;
  bannerError: string;
  onBannerEnabledChange: (value: boolean) => void;
  onBannerMessageChange: (value: string) => void;
  onBannerIdChange: (value: string) => void;
  onBannerHrefChange: (value: string) => void;
  onBannerToneChange: (value: AnnouncementBannerTone) => void;
  onBannerDismissibleChange: (value: boolean) => void;
  freeSolutionLanguages: string[];
  onToggleLanguage: (langId: string) => void;
  brandContactEmail: string;
  brandAuthorName: string;
  brandError: string;
  onContactEmailChange: (value: string) => void;
  onAuthorNameChange: (value: string) => void;
  limitDefs: readonly RuntimeLimitDef[];
  limits: Record<string, number>;
  limitsError: string;
  onLimitChange: (key: string, value: number) => void;
  onResetLimits: () => void;
  pendingChanges: ConfigChange[];
  dirty: boolean;
  saveNote: string;
}

export function renderConfigWorkbenchPanel(p: ConfigPanelRenderProps): ReactNode {
  if (p.loading && p.kind !== 'flags' && p.kind !== 'reports') {
    return <LoadingLine>Loading site config…</LoadingLine>;
  }
  if (p.loadError && p.kind !== 'flags' && p.kind !== 'reports') {
    return <ErrorRetry message={p.loadError} onRetry={p.reloadAll} />;
  }
  switch (p.kind) {
    case 'reports':
      return <DailyReportSettingsPanel />;
    case 'flags':
      return (
        <FlagsSummaryPanel
          canViewFlags={p.canViewFlags}
          flagSnapshot={p.flagSnapshot}
          flagsLoading={p.flagsLoading}
          flagLoadError={p.flagLoadError}
          onRetry={p.onRetryFlags}
        />
      );
    case 'layout':
      return (
        <LayoutConfigPanel
          heroSlug={p.heroSlug}
          pageSlugs={p.pageSlugs}
          slugValid={p.slugValid}
          slugsChecked={p.slugsChecked}
          pagesLoading={p.pagesLoading}
          pagesError={p.pagesError}
          saving={p.saving}
          readOnly={p.readOnly}
          canSave={p.canSave}
          onHeroSlugChange={p.onHeroSlugChange}
          onRetryPages={p.onRetryPages}
          onSubmit={p.onSubmit}
        />
      );
    case 'maintenance':
      return (
        <MaintenanceConfigPanel
          maintenanceEnabled={p.maintenanceEnabled}
          maintenanceMessage={p.maintenanceMessage}
          saving={p.saving}
          readOnly={p.readOnly}
          canSave={p.canSave}
          onEnabledChange={p.onMaintenanceEnabledChange}
          onMessageChange={p.onMaintenanceMessageChange}
          onSubmit={p.onSubmit}
        />
      );
    case 'legal':
      return (
        <LegalTermsConfigPanel
          legalVersion={p.legalVersion}
          legalUrl={p.legalUrl}
          legalEffectiveAt={p.legalEffectiveAt}
          legalError={p.legalError}
          saving={p.saving}
          readOnly={p.readOnly}
          canSave={p.canSave}
          onVersionChange={p.onLegalVersionChange}
          onUrlChange={p.onLegalUrlChange}
          onEffectiveAtChange={p.onLegalEffectiveAtChange}
          onSubmit={p.onSubmit}
        />
      );
    case 'banner':
      return (
        <AnnouncementBannerConfigPanel
          bannerEnabled={p.bannerEnabled}
          bannerId={p.bannerId}
          bannerMessage={p.bannerMessage}
          bannerHref={p.bannerHref}
          bannerTone={p.bannerTone}
          bannerDismissible={p.bannerDismissible}
          bannerError={p.bannerError}
          saving={p.saving}
          readOnly={p.readOnly}
          canSave={p.canSave}
          onEnabledChange={p.onBannerEnabledChange}
          onMessageChange={p.onBannerMessageChange}
          onIdChange={p.onBannerIdChange}
          onHrefChange={p.onBannerHrefChange}
          onToneChange={p.onBannerToneChange}
          onDismissibleChange={p.onBannerDismissibleChange}
          onSubmit={p.onSubmit}
        />
      );
    case 'languages':
      return (
        <SolutionLanguagesPanel
          freeSolutionLanguages={p.freeSolutionLanguages}
          saving={p.saving}
          readOnly={p.readOnly}
          canSave={p.canSave}
          onToggleLanguage={p.onToggleLanguage}
          onSubmit={p.onSubmit}
        />
      );
    case 'brand':
      return (
        <BrandConfigPanel
          contactEmail={p.brandContactEmail}
          authorName={p.brandAuthorName}
          brandError={p.brandError}
          saving={p.saving}
          readOnly={p.readOnly}
          onContactEmailChange={p.onContactEmailChange}
          onAuthorNameChange={p.onAuthorNameChange}
          onSubmit={p.onSubmit}
        />
      );
    case 'limits':
      return (
        <RuntimeLimitsPanel
          limitDefs={p.limitDefs}
          limits={p.limits}
          limitsError={p.limitsError}
          saving={p.saving}
          readOnly={p.readOnly}
          onLimitChange={p.onLimitChange}
          onResetAll={p.onResetLimits}
          onSubmit={p.onSubmit}
        />
      );
    case 'jobs':
      return <JobsSettingsPanel readOnly={p.readOnly} />;
    case 'preview':
      return (
        <ConfigPreviewPanel
          heroSlug={p.heroSlug}
          maintenanceEnabled={p.maintenanceEnabled}
          legalVersion={p.legalVersion}
          bannerEnabled={p.bannerEnabled}
          pendingChanges={p.pendingChanges}
          slugValid={p.slugValid}
          legalError={p.legalError}
          bannerError={p.bannerError}
          dirty={p.dirty}
          saveNote={p.saveNote}
        />
      );
    default:
      return null;
  }
}
