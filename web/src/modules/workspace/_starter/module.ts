import { CompassIcon, PanelRightIcon, ShieldIcon, SparklesIcon } from 'lucide-react';
import { defineModule, moduleHomePath } from '@linearbits/sdk';

export default defineModule({
  id: 'starter',
  suite: 'kernel',
  title: 'Starter',
  description:
    'Reference @linearbits/sdk drop-in platform module covering every contribution surface.',
  icon: CompassIcon,
  category: 'Workspace',
  order: 999,
  scope: 'both',
  backendModules: [],
  featureFlag: 'ext_starter_enabled',
  featureFlags: [
    {
      key: 'ext_starter_enabled',
      label: 'Starter',
      description: 'Show the Starter reference module.',
      defaultOn: true,
      group: 'external',
    },
  ],
  pages: [
    {
      path: '',
      title: 'Starter',
      icon: CompassIcon,
      featureFlag: 'ext_starter_enabled',
      load: () => import('./HomePage'),
    },
  ],
  commands: [
    {
      id: 'ext-starter-open',
      title: 'Open Starter Module',
      subtitle: 'Reference module',
      keywords: ['starter', 'sdk', 'demo'],
      icon: SparklesIcon,
      featureFlag: 'ext_starter_enabled',
      run: (host) =>
        host.navigate(moduleHomePath('starter', { workspaceMode: host.workspace.mode })),
    },
  ],
  searchProviders: [
    {
      id: 'ext-starter-search',
      label: 'Starter',
      featureFlag: 'ext_starter_enabled',
      search: (query, host) => {
        if (!'starter'.includes(query.trim().toLowerCase())) return [];
        const solved = host.state.getLocal<number>('solved', 0);
        return [
          {
            id: 'ext-starter-hit-summary',
            title: `Starter (${new Intl.NumberFormat().format(solved)} solved)`,
            subtitle: 'Module',
            path: moduleHomePath('starter', { workspaceMode: host.workspace.mode }),
          },
        ];
      },
    },
  ],
  studioActions: [
    {
      id: 'ext-starter-studio',
      label: 'Starter',
      surfaces: ['problem', 'lesson'],
      icon: SparklesIcon,
      featureFlag: 'ext_starter_enabled',
      load: () => import('./StudioDrawer'),
    },
  ],
  shortcuts: [
    {
      id: 'ext-starter-hotkey',
      keys: 'Alt+Shift+S',
      description: 'Open the Starter module',
      featureFlag: 'ext_starter_enabled',
      run: (host) =>
        host.navigate(moduleHomePath('starter', { workspaceMode: host.workspace.mode })),
    },
  ],
  languages: [
    {
      id: 'starter-expr',
      label: 'Starter Expr',
      extensions: ['.expr'],
      loadLanguageSupport: async () => null,
      executeScratch: async (code) => {
        const lines = code
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line.length > 0 && !line.startsWith('#'));
        return {
          ok: true,
          stdout: `${lines.join('\n')}\n`,
          stderr: '',
        };
      },
    },
  ],
  hooks: [
    {
      id: 'ext-starter-solved',
      featureFlag: 'ext_starter_enabled',
      on: {
        'problem.solved': ({ problemId }, host) => {
          const solved = host.state.getLocal<number>('solved', 0) + 1;
          host.state.setLocal('solved', solved);
          host.state.setLocal('lastSolved', problemId);
        },
      },
    },
  ],
  panels: [
    {
      id: 'ext-starter-panel',
      title: 'Starter',
      category: 'Practice',
      modes: ['learn'],
      icon: PanelRightIcon,
      size: { w: 420, estH: 280 },
      tier: 'standard',
      featureFlag: 'ext_starter_enabled',
      loadBody: () => import('./Panel'),
    },
  ],
  settingsTabs: [
    {
      id: 'ext-starter-settings',
      label: 'Starter',
      featureFlag: 'ext_starter_enabled',
      load: () => import('./SettingsTab'),
    },
  ],
  adminModules: [
    {
      id: 'ext-starter-admin',
      title: 'Starter Admin',
      eyebrow: 'Reference module',
      description: 'Reference owner-only admin module.',
      capabilities: ['Diagnostics'],
      group: 'Platform',
      path: 'ext-starter-ops',
      icon: ShieldIcon,
      accent: '#38bdf8',
      load: () => import('./AdminPanel'),
    },
  ],
});
