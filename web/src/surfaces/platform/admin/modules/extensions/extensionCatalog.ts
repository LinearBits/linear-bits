import {
  BlocksIcon,
  BoxesIcon,
  GaugeIcon,
  LayersIcon,
  ServerIcon,
  ToggleRightIcon,
} from 'lucide-react';
import { ERP_SUITE_METADATA, normalizeErpSuiteId } from '@linearbits/sdk';
import type { AdminTabOption } from '@admin/shell/AdminTabs';
import type { AdminErpModuleStatus } from './extensionsAdminApi';

export type ExtensionsTab = 'overview' | 'core' | 'packs' | 'erp' | 'backend' | 'flags';

export const EXTENSIONS_TABS: readonly AdminTabOption<ExtensionsTab>[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: GaugeIcon,
    info: {
      summary:
        'Unified catalog of Core modules, @linearbits/sdk platform modules, external course packs, ERP domain suites, /api/ext/* Go modules, and release switches.',
      points: [
        'Inspect mounted Go subsystems, ERP domain suites, and extension health in one place.',
        'Verify GDPR erasure/export table coverage declared by PrivacyModule.',
        'Toggle global module switches without touching core configuration.',
      ],
    },
  },
  {
    id: 'core',
    label: 'Core Modules',
    icon: BoxesIcon,
    info: {
      summary:
        'Built-in platform modules that drop-in modules depend on, plus the Go core subsystems serving the API.',
      points: [
        'A module naming a core module in requires turns off whenever that module is off.',
        'Optional API subsystems show Not configured when this deployment lacks their settings.',
      ],
    },
  },
  {
    id: 'packs',
    label: 'Modules & Packs',
    icon: BlocksIcon,
    info: {
      summary:
        'In-tree @linearbits/sdk platform modules (src/modules/) and npm-installed @linearbits/sdk/plugin course packs.',
      points: [
        'Shows contributed pages, nav items, ⌘K commands, Studio actions, panels, languages, and animations.',
      ],
    },
  },
  {
    id: 'erp',
    label: 'ERP Suites',
    icon: LayersIcon,
    info: {
      summary:
        'Every embedded ERP backend domain module grouped by suite, with live runtime mount and health status.',
      points: [
        'Per-tenant module enablement overrides live in Admin → ERP Platform Ops → Tenant Modules.',
      ],
    },
  },
  {
    id: 'backend',
    label: 'Backend Modules',
    icon: ServerIcon,
    info: {
      summary:
        'Every Go app.Module mounted under /api/ext/<name>/ with live HealthModule, WorkerModule, and PrivacyModule telemetry.',
      points: [
        'Optional module health degradation is isolated from core /readyz so a module cannot take down deploys.',
      ],
    },
  },
  {
    id: 'flags',
    label: 'Module Flags',
    icon: ToggleRightIcon,
    info: {
      summary:
        'Audited release switches for ext_* module flags stored in public.feature_flag_overrides.',
      points: [
        'Changes write an admin_audit_log entry and immediately refresh site configuration.',
      ],
    },
  },
];
export const TAB_IDS = EXTENSIONS_TABS.map(({ id }) => id);

export function suiteLabel(rawSuite: string | undefined): string {
  if (!rawSuite) return 'Platform Kernel';
  const normalized = normalizeErpSuiteId(rawSuite);
  return normalized ? ERP_SUITE_METADATA[normalized].title : rawSuite;
}

export function groupErpModulesBySuite(
  erpModules: readonly AdminErpModuleStatus[],
): [string, AdminErpModuleStatus[]][] {
  const groups = new Map<string, AdminErpModuleStatus[]>();
  for (const mod of erpModules) {
    const label = suiteLabel(mod.suite);
    const list = groups.get(label) ?? [];
    list.push(mod);
    groups.set(label, list);
  }
  return [...groups.entries()];
}
