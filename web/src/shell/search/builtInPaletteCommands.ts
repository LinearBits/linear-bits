import { chordHint } from '@/lib/utils/keyboard';
import type { FeatureFlagKey } from '@/lib/featureFlags';
import { writeClipboardText } from '@/platform/clipboard';
import { OPEN_STUDIO_SHORTCUTS_EVENT } from '@/lib/navigation/studioShortcuts';
import { ROUTE_FLAG_GATES, type AppPage, type RouteFlagGate } from '@/lib/navigation/routeDefs';
import { pagePath } from '@/lib/navigation/appRoute';
import { ROUTE_COMMANDS } from '@/lib/navigation/routeManifest.generated';
import { jobsLink } from '@/lib/navigation/jobsRoute';
import {
  colorBlindPaletteActionLabel,
  moreContrastActionLabel,
} from '@/lib/chrome/appearanceLabels';
import {
  buildInterviewCommands,
  type CommandPaletteCommand,
} from '@/shell/workspace/commandPaletteModel';
import { openShortcutsHelp } from '@/shell/workspace/shortcutsHelpStore';
import { getPluginMeta } from '@/core/pluginMetaSummary';
import { DOJO_HUB_LABEL } from '@/lib/seo/site';
import { buildShareUrl, readShareFromUrl } from '@/store/navigation';
import { useCollabBridgeStore } from '@/store/collab';
import type {
  useWorkspaceAppearance,
  useWorkspaceCanvasAdd,
  useWorkspaceCanvasInterview,
  useWorkspaceChrome,
  useWorkspaceNavigation,
} from '@/store/workspace';

const ROUTE_GATES: Partial<Record<AppPage, RouteFlagGate>> = ROUTE_FLAG_GATES;

export interface BuiltInPaletteCommandDeps {
  activeItemId: string;
  canvasAdd: ReturnType<typeof useWorkspaceCanvasAdd>;
  canvasInterview: ReturnType<typeof useWorkspaceCanvasInterview>;
  contrast: ReturnType<typeof useWorkspaceAppearance>['contrast'];
  canvasVariant: ReturnType<typeof useWorkspaceNavigation>['canvasVariant'];
  dir: ReturnType<typeof useWorkspaceChrome>['dir'];
  enterApplyKit: () => void;
  enterCanvas: () => void;
  enterCertifications: () => void;
  enterDojo: () => void;
  enterJobSearch: () => void;
  enterJobs: () => void;
  enterJobsPipeline: () => void;
  enterJobsPreferences: () => void;
  enterPlans: () => void;
  enterResume: () => void;
  enterScratch: () => void;
  gate: (flags: readonly FeatureFlagKey[]) => boolean;
  jobsAccess: boolean;
  mode: ReturnType<typeof useWorkspaceNavigation>['mode'];
  navigateToAppUrl: (url: string) => void;
  palette: ReturnType<typeof useWorkspaceAppearance>['palette'];
  problemFocused: boolean;
  pushToast: (message: string, variant?: 'info' | 'good' | 'bad' | 'error') => void;
  setContrast: ReturnType<typeof useWorkspaceAppearance>['setContrast'];
  setMode: ReturnType<typeof useWorkspaceNavigation>['setMode'];
  setPalette: ReturnType<typeof useWorkspaceAppearance>['setPalette'];
  setPresent: ReturnType<typeof useWorkspaceChrome>['setPresent'];
  openSettings: ReturnType<typeof useWorkspaceChrome>['openSettings'];
  setSettingsOpen: ReturnType<typeof useWorkspaceChrome>['setSettingsOpen'];
  setTheme: ReturnType<typeof useWorkspaceAppearance>['setTheme'];
  theme: ReturnType<typeof useWorkspaceAppearance>['theme'];
  themePreset: ReturnType<typeof useWorkspaceAppearance>['themePreset'];
  productMode?: 'learn' | 'jobs' | 'erp';
}

const SHARED_COMMAND_IDS = new Set([
  'settings',
  'settings:templates',
  'theme',
  'palette',
  'contrast',
  'nav:shortcuts',
]);

function isBuiltInCommandInMode(id: string, mode: 'learn' | 'jobs' | 'erp'): boolean {
  if (id === 'nav:shortcuts') return mode !== 'erp';
  if (SHARED_COMMAND_IDS.has(id)) return true;
  const isJobsCommand = id.startsWith('nav:jobs') || id === 'nav:resumes' || id === 'nav:apply-kit';
  if (mode === 'jobs') return isJobsCommand;
  if (mode === 'erp') return false;
  return !isJobsCommand;
}

export function buildBuiltInPaletteCommands(
  deps: BuiltInPaletteCommandDeps,
): CommandPaletteCommand[] {
  const productMode = deps.productMode ?? 'learn';
  const {
    activeItemId,
    canvasAdd,
    canvasInterview,
    canvasVariant,
    contrast,
    dir,
    enterApplyKit,
    enterCanvas,
    enterCertifications,
    enterDojo,
    enterJobSearch,
    enterJobs,
    enterJobsPipeline,
    enterJobsPreferences,
    enterPlans,
    enterResume,
    enterScratch,
    gate,
    jobsAccess,
    mode,
    navigateToAppUrl,
    palette,
    problemFocused,
    pushToast,
    setContrast,
    setMode,
    setPalette,
    setPresent,
    openSettings,
    setSettingsOpen,
    setTheme,
    theme,
    themePreset,
  } = deps;

  const actions: CommandPaletteCommand[] = [
    {
      id: 'mode:play',
      label: 'Mode: Play',
      hint: 'action',
      keywords: ['practice', 'run animation'],
      run: () => setMode('play'),
    },
    {
      id: 'mode:learn',
      label: 'Mode: Learn',
      hint: 'action',
      keywords: ['study', 'explanation'],
      run: () => setMode('learn'),
    },
    ...((problemFocused || mode === 'visualize' || mode === 'play') && canvasVariant !== 'interview'
      ? [
          {
            id: 'present',
            label: 'Enter presentation mode',
            hint: 'action' as const,
            keywords: ['fullscreen'],
            run: () => setPresent(true),
          },
        ]
      : []),
    {
      id: 'settings',
      label: 'Open settings',
      hint: 'action',
      keywords: ['preferences', 'options'],
      run: () => setSettingsOpen(true),
    },
    {
      id: 'settings:templates',
      label: 'Your templates',
      hint: 'action',
      keywords: ['template', 'presets', 'saved templates', 'import templates', 'export templates'],
      run: () => openSettings('templates'),
    },
    {
      id: 'theme',
      label: `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`,
      hint: 'action',
      keywords: ['appearance'],
      run: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
    },
    {
      id: 'palette',
      label: colorBlindPaletteActionLabel(palette === 'cb'),
      hint: 'action',
      keywords: ['color blind', 'colorblind', 'accessibility'],
      run: () => setPalette(palette === 'cb' ? 'default' : 'cb'),
    },
    {
      id: 'contrast',
      label: moreContrastActionLabel(contrast === 'more'),
      hint: 'action',
      keywords: ['high contrast', 'accessibility', 'readability'],
      run: () => setContrast(contrast === 'more' ? 'standard' : 'more'),
    },
    {
      id: 'share',
      label: 'Copy share link',
      hint: 'action',
      keywords: ['copy url', 'permalink'],
      run: () => {
        const canvasFocus = mode === 'visualize' && !problemFocused;
        const pluginNumber = getPluginMeta(activeItemId)?.number;
        const current = readShareFromUrl() ?? {};
        const url = buildShareUrl(
          canvasFocus
            ? { ...current, mode, focus: 'canvas', theme, palette, themePreset, dir }
            : {
                ...current,
                item: activeItemId,
                ...(pluginNumber !== undefined ? { id: pluginNumber } : {}),
                mode,
                focus: 'problem',
                theme,
                palette,
                themePreset,
                dir,
              },
        );
        void writeClipboardText(url).catch(() => {
          pushToast("Couldn't copy the share link.", 'bad');
        });
      },
    },
    {
      id: 'nav:plans',
      label: 'Open Practice',
      hint: 'action',
      keywords: ['prep', 'interview plan', 'practice', 'study plans'],
      flags: ROUTE_FLAG_GATES.plans.keys,
      run: () => enterPlans(),
    },
    {
      id: 'nav:scratch',
      label: 'Open My Scratch',
      hint: 'action',
      keywords: ['scratch pad', 'bookmarks', 'saved', 'tags', 'notes', 'my scratch'],
      flags: ROUTE_FLAG_GATES.scratch.keys,
      run: () => enterScratch(),
    },
    {
      id: 'nav:canvas',
      label: 'Open interview board',
      hint: 'action',
      keywords: ['collab', 'whiteboard', 'interview', 'canvas'],
      flags: ROUTE_FLAG_GATES.interview.keys,
      run: () => enterCanvas(),
    },
    {
      id: 'nav:dojo',
      label: `Open ${DOJO_HUB_LABEL}`,
      hint: 'action',
      keywords: ['drills', 'vim', 'keyboard', 'arcade', 'games', 'practice'],
      flags: ROUTE_FLAG_GATES.dojo.keys,
      run: () => enterDojo(),
    },
    {
      id: 'nav:certifications',
      label: 'Open Certifications',
      hint: 'action',
      keywords: ['certificate', 'credential', 'award', 'badge', 'track'],
      flags: ROUTE_FLAG_GATES.certifications.keys,
      run: () => enterCertifications(),
    },
    ...(jobsAccess
      ? [
          {
            id: 'nav:jobs',
            label: 'Open Jobs',
            hint: 'action' as const,
            keywords: ['job board', 'career', 'job hunt', 'tech jobs', 'hiring'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => enterJobs(),
          },
          {
            id: 'nav:jobs-search',
            label: 'Find tech jobs',
            hint: 'action' as const,
            keywords: ['job search', 'roles', 'openings', 'remote jobs', 'positions'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => enterJobSearch(),
          },
          {
            id: 'nav:jobs-pipeline',
            label: 'Open job tracker',
            hint: 'action' as const,
            keywords: ['applications', 'pipeline', 'job inbox', 'recruiter', 'offers'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => enterJobsPipeline(),
          },
          {
            id: 'nav:resumes',
            label: 'Open Résumé Studio',
            hint: 'action' as const,
            keywords: ['resume', 'cv', 'ats', 'tailor'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => enterResume(),
          },
          {
            id: 'nav:apply-kit',
            label: 'Open AI Apply',
            hint: 'action' as const,
            keywords: ['auto apply', 'ai apply', 'apply queue', 'job extension'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => enterApplyKit(),
          },
          {
            id: 'nav:jobs-companies',
            label: 'Browse companies hiring',
            hint: 'action' as const,
            keywords: ['employers', 'company directory', 'hiring companies', 'careers page'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => navigateToAppUrl(jobsLink('companies')),
          },
          {
            id: 'nav:jobs-market',
            label: 'Open job market trends',
            hint: 'action' as const,
            keywords: ['market pulse', 'hiring trends', 'in-demand skills', 'job market'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => navigateToAppUrl(jobsLink('market')),
          },
          {
            id: 'nav:jobs-salaries',
            label: 'Compare tech salaries',
            hint: 'action' as const,
            keywords: ['salary', 'pay', 'compensation', 'benchmark', 'offer'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => navigateToAppUrl(jobsLink('salaries')),
          },
          {
            id: 'nav:jobs-inbox',
            label: 'Open job inbox',
            hint: 'action' as const,
            keywords: ['recruiter email', 'messages', 'replies', 'apply inbox'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => navigateToAppUrl(jobsLink('inbox')),
          },
          {
            id: 'nav:jobs-interviews',
            label: 'Open job interviews',
            hint: 'action' as const,
            keywords: ['interview requests', 'onsite', 'phone screen', 'interview calendar'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => navigateToAppUrl(jobsLink('interviews')),
          },
          {
            id: 'nav:jobs-mock',
            label: 'Start an AI mock interview',
            hint: 'action' as const,
            keywords: ['mock interview', 'practice interview', 'behavioral', 'interview practice'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => navigateToAppUrl(jobsLink('mockInterviews')),
          },
          {
            id: 'nav:jobs-scheduler',
            label: 'Open interview scheduler',
            hint: 'action' as const,
            keywords: ['availability', 'booking link', 'calendar', 'schedule interview'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => navigateToAppUrl(jobsLink('scheduler')),
          },
          {
            id: 'nav:jobs-writing-kit',
            label: 'Open cover letters',
            hint: 'action' as const,
            keywords: ['cover letter', 'writing kit', 'screening answers', 'templates'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => navigateToAppUrl(jobsLink('applyCoverLetters')),
          },
          {
            id: 'nav:jobs-work-search',
            label: 'Open work search record',
            hint: 'action' as const,
            keywords: ['unemployment', 'work search log', 'job search record', 'benefits'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => navigateToAppUrl(jobsLink('workSearch')),
          },
          {
            id: 'nav:jobs-hiring',
            label: 'Open Hiring workspace',
            hint: 'action' as const,
            keywords: ['employer', 'post a job', 'candidates', 'recruiting', 'hire'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => navigateToAppUrl(jobsLink('employer')),
          },
          {
            id: 'nav:jobs-preferences',
            label: 'Jobs preferences',
            hint: 'action' as const,
            keywords: ['job settings', 'job alerts', 'job notifications'],
            flags: ROUTE_FLAG_GATES.jobs.keys,
            run: () => enterJobsPreferences(),
          },
        ]
      : []),
    // Pages that declare `commands` in their `*.route.ts`, gated as the page.
    ...ROUTE_COMMANDS.map(({ page, to, ...command }) => {
      const gate = ROUTE_GATES[page];
      return {
        ...command,
        ...(gate ? { flags: gate.keys } : {}),
        run: () => navigateToAppUrl(`${pagePath(page)}${to ?? ''}`),
      };
    }),
    {
      id: 'collab:hub',
      label: 'Open Collaboration Hub',
      hint: chordHint('⌘⇧L'),
      keywords: [
        'collaborate',
        'share',
        'room',
        'invite',
        'chat',
        'comments',
        'toolkit',
        'follow',
        'boards',
        'interviews',
        'scheduling',
      ],
      run: () => useCollabBridgeStore.getState().openHub(),
    },
    {
      id: 'collab:boards',
      label: 'Collaboration: Boards & Rooms',
      hint: 'collab',
      keywords: ['boards', 'rooms', 'study', 'mock', 'interview', 'history', 'saved'],
      run: () => useCollabBridgeStore.getState().openHub('boards'),
    },
    {
      id: 'collab:scheduling',
      label: 'Collaboration: Scheduling',
      hint: 'collab',
      keywords: ['scheduling', 'booking', 'calendar', 'availability', 'calendly'],
      run: () => useCollabBridgeStore.getState().openHub('scheduling'),
    },
    {
      id: 'collab:people',
      label: 'Collaboration: People & Access',
      hint: 'collab',
      keywords: ['people', 'peers', 'participants', 'follow', 'lock', 'permissions'],
      run: () => useCollabBridgeStore.getState().openHub('people'),
    },
    {
      id: 'collab:chat',
      label: 'Collaboration: Room Chat',
      hint: 'collab',
      keywords: ['chat', 'messages', 'mention', 'reactions'],
      run: () => useCollabBridgeStore.getState().openHub('chat'),
    },
    {
      id: 'collab:comments',
      label: 'Collaboration: Comments',
      hint: 'collab',
      keywords: ['comments', 'threads', 'annotations'],
      run: () => useCollabBridgeStore.getState().openHub('comments'),
    },
    {
      id: 'collab:toolkit',
      label: 'Collaboration: Session Toolkit',
      hint: 'collab',
      keywords: ['toolkit', 'timer', 'polls', 'poker', 'retro', 'pulse'],
      run: () => useCollabBridgeStore.getState().openHub('tools'),
    },
    {
      id: 'nav:shortcuts',
      label: 'Keyboard shortcuts',
      hint: 'help',
      keywords: ['help', 'hotkeys', 'keymap', '?'],
      run: () =>
        canvasVariant === 'interview'
          ? window.dispatchEvent(new Event(OPEN_STUDIO_SHORTCUTS_EVENT))
          : openShortcutsHelp(),
    },
  ];

  const panelCmds: CommandPaletteCommand[] = (canvasAdd?.addableKinds ?? []).map((k) => ({
    id: `panel:${k.id}`,
    label: `Add panel: ${k.title}`,
    hint: 'panel',
    keywords: [k.id],
    run: () => canvasAdd?.onAddKind(k.id),
  }));
  const effectCmds: CommandPaletteCommand[] = (canvasAdd?.addableEffects ?? []).map((e) => ({
    id: `effect:${e.id}`,
    label: `Add effect: ${e.title}`,
    hint: 'effect',
    keywords: [e.id],
    run: () => canvasAdd?.onAddEffect?.(e.id),
  }));

  return [
    ...actions,
    ...buildInterviewCommands(canvasInterview, (message) => pushToast(message, 'error')),
    ...panelCmds,
    ...effectCmds,
  ]
    .filter(
      (command) => gate(command.flags ?? []) && isBuiltInCommandInMode(command.id, productMode),
    )
    .map((command) =>
      command.id === 'settings' && productMode !== 'learn'
        ? {
            ...command,
            hint: productMode === 'erp' ? 'ERP settings' : 'Jobs settings',
            run: () => navigateToAppUrl(productMode === 'erp' ? '/erp/settings' : '/jobs/settings'),
          }
        : command,
    );
}
