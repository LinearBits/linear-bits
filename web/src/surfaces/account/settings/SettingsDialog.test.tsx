/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { SettingsDialog } from './SettingsDialog';
import {
  readAppSidebarBehavior,
  resetAppSidebarPrefsForTests,
} from '@/store/user-prefs/appSidebarPrefs';
import { saveUserSettings } from './useUserSettingsSync';
import { patchDefaults, type SettingsTab } from '@/store/workspace';

const chrome = vi.hoisted(() => ({
  settingsOpen: true,
  setSettingsOpen: vi.fn(),
  settingsTab: 'appearance' as SettingsTab,
  setSettingsTab: vi.fn(),
}));

const appearance = vi.hoisted(() => ({
  theme: 'dark' as 'dark' | 'light',
  setTheme: vi.fn(),
  palette: 'default' as const,
  setPalette: vi.fn(),
  density: 'compact' as const,
  setDensity: vi.fn(),
  themePreset: 'default' as const,
  setThemePreset: vi.fn(),
  layoutPreset: 'focus' as const,
  setLayoutPreset: vi.fn(),
  tweaks: { sound: false, narrate: false, animate: true, controls: true },
  toggleTweak: vi.fn(),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceChrome: () => chrome,
  useWorkspaceCanvasHud: () => null,
  useWorkspaceAppearance: () => appearance,
  patchDefaults: vi.fn(),
}));
vi.mock('@/store/user-prefs', () => ({
  useProgrammingLanguage: () => ['go', vi.fn()],
}));
const authState = vi.hoisted(() => ({ isAnonymous: true }));
const personalization = vi.hoisted(() => ({
  canMark: true,
  canSave: true,
  savesToAccount: false,
  hideForGuest: false,
  needsSignIn: true,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(),
}));
vi.mock('@/shell/auth', () => ({ useAuth: () => ({ isAnonymous: authState.isAnonymous }) }));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => personalization,
}));
// The tab-strip section follows the strip's own mount predicate.
vi.mock('@/shell/sidebarViewer', () => ({
  useTabStripViewer: () => !authState.isAnonymous,
}));
vi.mock('@/surfaces/account/settings/useUserSettingsSync', () => ({ saveUserSettings: vi.fn() }));
const flags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: (key: string) => !flags.off.has(key),
}));
vi.mock('@/surfaces/account/settings/ProfileIntegrationsSection', () => ({
  ProfileIntegrationsSection: () => null,
}));

function openDialog() {
  const opener = document.createElement('button');
  document.body.append(opener);
  opener.focus();
  const view = render(<SettingsDialog />);
  return { opener, view, dialog: screen.getByRole('dialog', { name: 'Settings' }) };
}

describe('SettingsDialog', () => {
  beforeEach(() => {
    chrome.settingsOpen = true;
    chrome.settingsTab = 'appearance';
    appearance.theme = 'dark';
    Object.assign(appearance.tweaks, { sound: false, narrate: false, animate: true });
    authState.isAnonymous = true;
    personalization.canMark = true;
    personalization.canSave = true;
    personalization.savesToAccount = false;
    personalization.needsSignIn = true;
    personalization.pending = false;
    personalization.planUnresolved = false;
    // The Escape spec asserts an exact call count, so it must not inherit any.
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    document.body.replaceChildren();
    flags.off.clear();
    vi.unstubAllGlobals();
  });

  it('drops the Narration toggle while the narration flag is off', () => {
    vi.stubGlobal('speechSynthesis', {});
    vi.stubGlobal('SpeechSynthesisUtterance', function FakeUtterance() {});
    chrome.settingsTab = 'feedback';
    const { dialog, view } = openDialog();
    expect(within(dialog).getByText('Narration')).toBeTruthy();
    view.unmount();

    flags.off.add('narration');
    const reopened = openDialog();
    expect(within(reopened.dialog).queryByText('Narration')).toBeNull();
    expect(within(reopened.dialog).getByText('Sound cues')).toBeTruthy();
  });

  it('hides unavailable speech controls and still saves device sound and motion', () => {
    vi.stubGlobal('speechSynthesis', undefined);
    vi.stubGlobal('SpeechSynthesisUtterance', undefined);
    chrome.settingsTab = 'feedback';
    Object.assign(appearance.tweaks, { sound: true, narrate: true, animate: false });

    const { dialog } = openDialog();
    expect(within(dialog).queryByText('Narration')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(patchDefaults).toHaveBeenCalledWith(
      expect.objectContaining({ sound: true, narrate: true, animate: false }),
    );
    expect(saveUserSettings).not.toHaveBeenCalled();
  });

  it('declares modal semantics on the panel, not the click-to-close backdrop', () => {
    const { dialog } = openDialog();

    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.classList.contains('settings-dialog')).toBe(true);
    // The backdrop closes on click, so it must never be the modal element itself.
    expect(dialog.parentElement?.getAttribute('role')).toBeNull();
  });

  it('opens with the close button focused', () => {
    const { dialog } = openDialog();

    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Close settings' }),
    );
  });

  it('keeps Tab inside the dialog in both directions', () => {
    const { dialog } = openDialog();
    const close = within(dialog).getByRole('button', { name: 'Close settings' });
    const save = within(dialog).getByRole('button', { name: 'Save' });

    save.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(save);
  });

  it('links the active panel and moves focus among tabs with the keyboard', () => {
    const { dialog } = openDialog();
    const appearanceTab = within(dialog).getByRole('tab', { name: 'Appearance' });
    const extensionsTab = within(dialog).getByRole('tab', { name: 'Extensions' });
    const panel = within(dialog).getByRole('tabpanel', { name: 'Appearance' });
    expect(appearanceTab.getAttribute('aria-controls')).toBe(panel.id);
    expect(extensionsTab.tabIndex).toBe(-1);
    appearanceTab.focus();
    fireEvent.keyDown(appearanceTab, { key: 'End' });
    expect(chrome.setSettingsTab).toHaveBeenCalledWith('extensions');
    expect(document.activeElement).toBe(extensionsTab);
  });

  it('moves vertically through the settings rail at desktop widths', () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query === '(min-width: 640px)',
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }) as unknown as MediaQueryList,
    );
    try {
      const { dialog } = openDialog();
      const list = within(dialog).getByRole('tablist', { name: 'Settings sections' });
      expect(list.getAttribute('aria-orientation')).toBe('vertical');
      const appearanceTab = within(list).getByRole('tab', { name: 'Appearance' });
      appearanceTab.focus();
      fireEvent.keyDown(appearanceTab, { key: 'ArrowDown' });
      expect(chrome.setSettingsTab).toHaveBeenCalledWith('workspace');
      expect(document.activeElement).toBe(within(list).getByRole('tab', { name: 'Workspace' }));
    } finally {
      matchMedia.mockRestore();
    }
  });

  it('keeps the current section in place on edits and starts each new tab at the top', () => {
    const { view, dialog } = openDialog();
    const panel = within(dialog).getByRole('tabpanel');
    expect(
      within(panel)
        .getAllByRole('heading', { level: 3 })
        .map((el) => el.textContent),
    ).toEqual(['Display']);
    panel.scrollTop = 236;
    appearance.theme = 'light';
    view.rerender(<SettingsDialog />);
    expect(panel.scrollTop).toBe(236);
    chrome.settingsTab = 'profile';
    view.rerender(<SettingsDialog />);
    expect(within(dialog).getByRole('tabpanel', { name: 'Integrations' }).scrollTop).toBe(0);
  });

  it('keeps workspace defaults separate and preserves the saved snap preference outside canvas', () => {
    chrome.settingsTab = 'workspace';
    const { dialog } = openDialog();
    const panel = within(dialog).getByRole('tabpanel', { name: 'Workspace' });
    expect(within(panel).getByText('Code language')).toBeTruthy();
    expect(within(panel).queryByText('Theme preset')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(patchDefaults).toHaveBeenCalledOnce();
    expect(vi.mocked(patchDefaults).mock.lastCall?.[0]).not.toHaveProperty('snap');
  });

  it('clears the sync confirmation when the current settings differ from what was saved', async () => {
    authState.isAnonymous = false;
    personalization.savesToAccount = true;
    vi.mocked(saveUserSettings).mockResolvedValueOnce(true);
    const { dialog, view } = openDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Synced to your account')).toBeTruthy();

    appearance.theme = 'light';
    view.rerender(<SettingsDialog />);
    expect(within(dialog).queryByText('Synced to your account')).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeTruthy();
  });

  it('keeps a previous dialog session’s save from reporting success in a reopened dialog', async () => {
    authState.isAnonymous = false;
    personalization.savesToAccount = true;
    let finish!: (saved: boolean) => void;
    vi.mocked(saveUserSettings).mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    const { dialog, view } = openDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    chrome.settingsOpen = false;
    view.rerender(<SettingsDialog />);
    chrome.settingsOpen = true;
    view.rerender(<SettingsDialog />);
    await act(async () => finish(true));
    expect(screen.queryByText('Synced to your account')).toBeNull();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  });

  it('closes on Escape exactly once', () => {
    openDialog();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(chrome.setSettingsOpen).toHaveBeenCalledTimes(1);
    expect(chrome.setSettingsOpen).toHaveBeenCalledWith(false);
  });

  it('restores focus to whatever opened it', () => {
    const { opener, view } = openDialog();

    chrome.settingsOpen = false;
    view.rerender(<SettingsDialog />);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('exposes clear tabs on quit under the tab strip controls for signed-in learners', () => {
    authState.isAnonymous = false;
    chrome.settingsTab = 'workspace';
    const { dialog } = openDialog();
    expect(within(dialog).getByText('Clear tabs on quit')).toBeTruthy();
    authState.isAnonymous = true;
  });

  it('hides the tab strip controls from guests, who never see the strip', () => {
    authState.isAnonymous = true;
    chrome.settingsTab = 'workspace';
    const { dialog } = openDialog();
    expect(within(dialog).queryByText('Clear tabs on quit')).toBeNull();
    expect(within(dialog).queryByText('Tab strip')).toBeNull();
  });

  it('tells guests their settings stay in this browser until they sign in and go Pro', () => {
    authState.isAnonymous = true;
    personalization.canMark = false;
    const { dialog } = openDialog();
    expect(within(dialog).getByText(/Saved in this browser/)).toBeTruthy();
    expect(
      within(dialog).getByRole('button', {
        name: /Sign in and get Pro to save your settings to your account/i,
      }),
    ).toBeTruthy();
  });

  it('waits for personalization resolution before showing the Free settings-sync upsell', () => {
    authState.isAnonymous = false;
    personalization.canMark = false;
    personalization.needsSignIn = false;
    personalization.pending = true;
    personalization.planUnresolved = true;
    const { dialog, view } = openDialog();
    expect(
      within(dialog).queryByRole('button', { name: /Get Pro to save your settings/i }),
    ).toBeNull();

    personalization.pending = false;
    personalization.planUnresolved = false;
    view.rerender(<SettingsDialog />);
    const cta = within(dialog).getByRole('button', { name: /Get Pro to save your settings/i });
    fireEvent.click(cta);
    expect(personalization.requireAccount).toHaveBeenCalledTimes(1);
  });

  it('exposes the Supabase Sidebar control in Appearance and persists mode changes', () => {
    localStorage.clear();
    resetAppSidebarPrefsForTests();
    chrome.settingsTab = 'appearance';
    const { dialog } = openDialog();

    const group = within(dialog).getByRole('group', { name: 'Sidebar control' });
    expect(
      within(group).getByRole('button', { name: 'Expand on hover' }).getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(within(group).getByRole('button', { name: 'Expanded' }));
    expect(readAppSidebarBehavior()).toBe('open');
    fireEvent.click(within(group).getByRole('button', { name: 'Collapsed' }));
    expect(readAppSidebarBehavior()).toBe('closed');
  });
});
