/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';

vi.mock('./overlays', () => ({
  ConsoleSheet: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <div data-testid="sheet">{children}</div> : null,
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
import { defaultConsoleConfig, resetConsoleConfig, setFeatureEnabled } from './consoleConfig';
import { exportTemplateJson, getTemplate, saveTemplate } from './consoleTemplates';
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

function openProfilesTab() {
  setStudioOverlay('settings');
  render(<ConsoleSettingsSheet />);
  fireEvent.click(screen.getByRole('button', { name: 'Profiles' }));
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

  it('confirms an applied profile and pushes its plan into the prep draft', () => {
    openProfilesTab();
    fireEvent.change(screen.getByLabelText('Apply console profile'), {
      target: { value: 'system-design' },
    });
    expect(screen.getByRole('status').textContent).toContain('Applied "System-design loop"');
    expect(getPrepDraft().durationMinutes).toBe(60);
    expect(getPrepDraft().focus).toEqual(['system-design', 'behavioral']);
  });

  it('saves the current setup from the prep draft, not a stale launch config', () => {
    // Left behind by the previous interview.
    setStudioLaunchConfig(
      buildInterviewLaunchConfig({ ...defaultInterviewPrepDraft(), durationMinutes: 30 }),
    );
    updatePrepDraft('durationMinutes', 60);
    updatePrepDraft('focus', ['system-design']);
    openProfilesTab();

    fireEvent.change(screen.getByPlaceholderText('Profile name…'), {
      target: { value: 'My loop' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    const select = screen.getByLabelText<HTMLSelectElement>('Apply console profile');
    const saved = getTemplate(select.value)!;
    expect(saved.name).toBe('My loop');
    expect(saved.durationMinutes).toBe(60);
    expect(saved.focus).toEqual(['system-design']);
  });

  it('requires a confirm step before deleting a saved profile', () => {
    saveTemplate({
      id: 'custom-del',
      name: 'Deletable',
      layout: { preset: 'split', mutedChannels: [], maximizedKind: null },
      config: defaultConsoleConfig(),
      durationMinutes: 45,
      focus: ['coding'],
    });
    openProfilesTab();
    fireEvent.change(screen.getByLabelText('Apply console profile'), {
      target: { value: 'custom-del' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete saved profile' }));
    expect(getTemplate('custom-del')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(getTemplate('custom-del')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete saved profile' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(getTemplate('custom-del')).toBeUndefined();
    expect(screen.getByRole('status').textContent).toContain('Deleted "Deletable"');
  });

  it('shows a clear error for a malformed import file', async () => {
    openProfilesTab();
    const input = screen.getByLabelText('Import console profile file');
    const bad = new File(['not json'], 'bad.json', { type: 'application/json' });
    await act(async () => {
      fireEvent.change(input, { target: { files: [bad] } });
    });
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('not valid JSON');
    });
  });

  it('imports a valid profile file and selects it', async () => {
    openProfilesTab();
    const input = screen.getByLabelText('Import console profile file');
    const good = new File([exportTemplateJson(getTemplate('balanced')!)], 'balanced.json', {
      type: 'application/json',
    });
    await act(async () => {
      fireEvent.change(input, { target: { files: [good] } });
    });
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('Imported "Balanced screen"');
    });
    const select = screen.getByLabelText<HTMLSelectElement>('Apply console profile');
    expect(select.value).toMatch(/^tpl/);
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
