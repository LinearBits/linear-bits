/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';

vi.mock('./overlays', () => ({
  ConsoleSheet: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <div data-testid="sheet">{children}</div> : null,
  useLayeredEscape: () => undefined,
}));

vi.mock('@/styles/themes/registry', () => ({
  THEME_META: [],
}));

const appearanceMocks = vi.hoisted(() => ({
  theme: 'light',
  setTheme: vi.fn(),
  density: 'compact',
  setDensity: vi.fn(),
  palette: 'default',
  setPalette: vi.fn(),
  themePreset: 'default',
  setThemePreset: vi.fn(),
  tweaks: { animate: true, sound: true },
  toggleTweak: vi.fn(),
  openSettings: vi.fn(),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspace: () => appearanceMocks,
  useWorkspaceAppearance: () => appearanceMocks,
  useWorkspaceChrome: () => ({
    openSettings: appearanceMocks.openSettings,
  }),
}));

import { ConsoleSettingsSheet } from './ConsoleSettingsSheet';
import {
  defaultConsoleConfig,
  getConsoleConfig,
  resetConsoleConfig,
  setFeatureEnabled,
} from './consoleConfig';
import { exportTemplateJson, getTemplate, listTemplates, saveTemplate } from './consoleTemplates';
import { resetTemplateLibrariesForTests } from '@/lib/templates';
import { ToastContext } from '@linearbits/shared/ui/toast';
import {
  __resetPrepStoreForTests,
  getPrepDraft,
  updatePrepDraft,
} from '@/store/interview/prepDraftStore';
import { resetLayoutPrefs, setStudioLaunchConfig, setStudioOverlay } from './studioStore';
import {
  buildInterviewLaunchConfig,
  defaultInterviewPrepDraft,
} from '@/lib/interview/interviewLaunch';

const toast = vi.fn();

// Fetched on demand in the app. On a busy machine the first load can outlast a test's own wait.
beforeAll(async () => {
  await import('./ConsoleProfilesSection');
}, 60_000);

async function openProfilesTab() {
  setStudioOverlay('settings');
  render(
    <ToastContext.Provider value={{ push: toast }}>
      <ConsoleSettingsSheet />
    </ToastContext.Provider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Profiles' }));
  await screen.findByRole('button', { name: 'Save this setup' });
}

afterEach(() => {
  act(() => {
    setStudioOverlay(null);
    resetConsoleConfig();
    resetLayoutPrefs();
    __resetPrepStoreForTests();
    setStudioLaunchConfig(null);
  });
  localStorage.clear();
  resetTemplateLibrariesForTests();
  toast.mockReset();
});

describe('ConsoleSettingsSheet', () => {
  it('gates the Profiles tab behind the templates feature', async () => {
    const runtime = createTestRuntime();
    setStudioOverlay('settings', runtime);
    render(
      <RuntimeProvider runtime={runtime}>
        <ConsoleSettingsSheet />
      </RuntimeProvider>,
    );
    expect(screen.getByRole('button', { name: 'Profiles' })).toBeTruthy();
    act(() => setFeatureEnabled('templates', false, runtime));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Profiles' })).toBeNull();
    });
  });

  it('confirms an applied profile and pushes its plan into the prep draft', async () => {
    await openProfilesTab();
    fireEvent.click(screen.getByRole('button', { name: 'System-design loop' }));
    expect(screen.getByText(/^Applied "System-design loop"/)).toBeTruthy();
    expect(getPrepDraft().durationMinutes).toBe(60);
    expect(getPrepDraft().focus).toEqual(['system-design', 'behavioral']);
  });

  it('saves the current setup from the prep draft, not a stale launch config', async () => {
    // Left behind by the previous interview.
    setStudioLaunchConfig(
      buildInterviewLaunchConfig({ ...defaultInterviewPrepDraft(), durationMinutes: 30 }),
    );
    updatePrepDraft('durationMinutes', 60);
    updatePrepDraft('focus', ['system-design']);
    await openProfilesTab();

    fireEvent.click(screen.getByRole('button', { name: 'Save this setup' }));
    fireEvent.change(screen.getByRole('textbox', { name: /^Name/ }), {
      target: { value: 'My loop' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    const saved = listTemplates().find((item) => item.name === 'My loop')!;
    expect(saved.durationMinutes).toBe(60);
    expect(saved.focus).toEqual(['system-design']);
    expect(screen.getByRole('button', { name: 'My loop' })).toBeTruthy();
  });

  it('sets only the parts a profile keeps', async () => {
    updatePrepDraft('durationMinutes', 90);
    await openProfilesTab();
    fireEvent.click(screen.getByRole('button', { name: 'Save this setup' }));
    fireEvent.change(screen.getByRole('textbox', { name: /^Name/ }), {
      target: { value: 'Sales scorecard' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Next: Configuration/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Console features' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Length and focus' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Scorecard template' }), {
      target: { value: 'sales' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    updatePrepDraft('durationMinutes', 30);
    setFeatureEnabled('followUps', false);
    fireEvent.click(screen.getByRole('button', { name: 'Sales scorecard' }));
    expect(getConsoleConfig().rubricTemplateId).toBe('sales');
    expect(getConsoleConfig().features.followUps).toBe(false);
    expect(getPrepDraft().durationMinutes).toBe(30);
  });

  it('deletes a saved profile with a way back', async () => {
    const { id } = saveTemplate({
      id: 'custom-del',
      name: 'Deletable',
      layout: { preset: 'split', mutedChannels: [], maximizedKind: null },
      config: defaultConsoleConfig(),
      durationMinutes: 45,
      focus: ['coding'],
    });
    await openProfilesTab();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Deletable' }));
    expect(getTemplate(id)).toBeUndefined();
    expect(screen.queryByRole('button', { name: 'Deletable' })).toBeNull();

    const [message, , action] = toast.mock.calls[0]!;
    expect(message).toContain('Deletable');
    act(() => action.onClick());
    expect(getTemplate(id)?.name).toBe('Deletable');
    expect(screen.getByRole('button', { name: 'Deletable' })).toBeTruthy();
  });

  it('shows a clear error for a malformed import file', async () => {
    await openProfilesTab();
    const input = screen.getByLabelText('Import console profile file');
    const bad = new File(['not json'], 'bad.json', { type: 'application/json' });
    await act(async () => {
      fireEvent.change(input, { target: { files: [bad] } });
    });
    await waitFor(() => {
      expect(screen.getByText(/not valid JSON/)).toBeTruthy();
    });
  });

  it('imports a valid profile file and selects it', async () => {
    await openProfilesTab();
    const input = screen.getByLabelText('Import console profile file');
    const good = new File([exportTemplateJson(getTemplate('balanced')!)], 'balanced.json', {
      type: 'application/json',
    });
    await act(async () => {
      fireEvent.change(input, { target: { files: [good] } });
    });
    await waitFor(() => {
      expect(screen.getByText('Imported "Balanced screen".')).toBeTruthy();
    });
    const cards = screen.getAllByRole('button', { name: 'Balanced screen' });
    expect(cards.map((card) => card.getAttribute('aria-current'))).toEqual(['true', null]);
  });

  it('renders appearance tab and allows toggling sound cues and previewing test chime', () => {
    setStudioOverlay('settings');
    render(<ConsoleSettingsSheet />);
    fireEvent.click(screen.getByRole('button', { name: 'Appearance' }));

    expect(screen.getByText('Sound cues')).toBeTruthy();
    const testChimeBtn = screen.getByRole('button', { name: 'Preview sound cue' });
    expect(testChimeBtn).toBeTruthy();
    // Test chime button can be clicked without error
    fireEvent.click(testChimeBtn);

    const soundToggle = screen.getByLabelText('Sound cues');
    fireEvent.click(soundToggle);
    expect(appearanceMocks.toggleTweak).toHaveBeenCalledWith('sound');
  });
});
