/**
 * @vitest-environment happy-dom
 */
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedbackHost } from './FeedbackHost';

const launcherSpy = vi.fn();
const navigation = {
  route: 'home',
  mode: 'learn',
  activeItemId: 'two-sum',
  problemFocused: false,
  hubPage: 'dashboard',
};

vi.mock('@linearbits/shared/feedback/FeedbackLauncher', () => ({
  FeedbackLauncher: (props: Record<string, unknown>) => {
    launcherSpy(props);
    return (
      <button tabIndex={0} className="lb-fb-launcher">
        Feedback
      </button>
    );
  },
}));

let mockProfile: Record<string, unknown> | null = null;

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => (mockProfile ? { profile: mockProfile } : null),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => navigation,
  useWorkspaceAppearance: () => ({ theme: 'dark', themePreset: 'default' }),
}));

vi.mock('@/store/user-prefs/programmingLanguage', () => ({
  useProgrammingLanguage: () => ['python', vi.fn()],
}));

describe('FeedbackHost', () => {
  beforeEach(() => {
    launcherSpy.mockClear();
    navigation.route = 'home';
    navigation.mode = 'learn';
    navigation.activeItemId = 'two-sum';
    navigation.problemFocused = false;
    navigation.hubPage = 'dashboard';
    mockProfile = null;
  });

  it('keeps a floating bottom-right launcher on the landing route', () => {
    const { container } = render(<FeedbackHost />);

    expect(container.querySelector('.learn-feedback-host--docked')).toBeNull();
    expect(container.querySelector('.lb-fb-launcher')).not.toBeNull();
    expect(launcherSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        route: 'home',
        placement: 'bottom-right',
        extraContext: expect.objectContaining({
          language: 'python',
          theme: 'dark',
          themePreset: 'default',
          mode: 'learn',
          hubPage: 'dashboard',
        }),
      }),
    );
    expect(launcherSpy.mock.calls.at(-1)?.[0]).toMatchObject({ triggerHidden: false });
  });

  it('hides the floating trigger on immersive routes and attaches the focused item', () => {
    for (const route of ['workspace', 'learn-memory', 'dojo', 'erp', 'jobs'] as const) {
      launcherSpy.mockClear();
      navigation.route = route;
      navigation.problemFocused = true;
      const { container, unmount } = render(<FeedbackHost />);

      expect(container.querySelector('.learn-feedback-host--docked')).toBeNull();
      expect(container.querySelector('.lb-fb-launcher')).not.toBeNull();
      expect(launcherSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          route,
          placement: 'bottom-right',
          extraContext: expect.objectContaining({
            itemId: 'two-sum',
            language: 'python',
            mode: 'learn',
          }),
        }),
      );
      const extra = launcherSpy.mock.calls.at(-1)?.[0]?.extraContext as Record<string, unknown>;
      expect(extra).not.toHaveProperty('hubPage');
      expect(launcherSpy.mock.calls.at(-1)?.[0]).toMatchObject({ triggerHidden: true });
      unmount();
    }
  });

  it('keeps the floating trigger on the Library and mobile routes', () => {
    for (const route of ['workspace', 'mobile'] as const) {
      launcherSpy.mockClear();
      navigation.route = route;
      navigation.problemFocused = false;
      const { unmount } = render(<FeedbackHost />);

      expect(launcherSpy.mock.calls.at(-1)?.[0]).toMatchObject({ triggerHidden: false });
      unmount();
    }
  });
});

describe('FeedbackHost operator gating', () => {
  beforeEach(() => {
    launcherSpy.mockClear();
    mockProfile = null;
  });

  function lastProps() {
    return launcherSpy.mock.calls.at(-1)?.[0] as Record<string, unknown>;
  }

  const account = {
    id: 'p-1',
    email: 'ada@example.com',
    display_name: 'Ada',
    is_anonymous: false,
  };

  it('gives a signed-out visitor the reporter form', () => {
    render(<FeedbackHost />);
    expect(lastProps()).toMatchObject({ operator: false });
    expect(lastProps().inboxUrl).toBeUndefined();
  });

  it('gives an ordinary account the reporter form', () => {
    mockProfile = { ...account };
    render(<FeedbackHost />);
    expect(lastProps()).toMatchObject({ operator: false, accountEmail: 'ada@example.com' });
  });

  it('gives the platform owner the task form, with a way into the inbox', () => {
    mockProfile = { ...account, email: 'admin@linearbits.com', admin_role: 'owner' };
    render(<FeedbackHost />);
    expect(lastProps()).toMatchObject({ operator: true });
    expect((lastProps().inboxUrl as (id: string) => string)('fb-9')).toBe(
      '/admin/feedback?open=fb-9',
    );
  });

  it('follows the feedback grant for an admin, not the role alone', () => {
    // The predicate mirrors the Go handler's CanManageFeedback, so a granted
    // admin and an ungranted one must not get the same form: one of them would
    // be filling in fields the server is about to discard.
    mockProfile = { ...account, admin_role: 'admin', admin_modules: {} };
    const ungranted = render(<FeedbackHost />);
    expect(lastProps()).toMatchObject({ operator: false });
    ungranted.unmount();

    mockProfile = { ...account, admin_role: 'admin', admin_modules: { feedback: 'view' } };
    render(<FeedbackHost />);
    expect(lastProps()).toMatchObject({ operator: true });
  });

  it('keeps the task form away from an editor, who has no feedback access', () => {
    mockProfile = { ...account, admin_role: 'editor' };
    render(<FeedbackHost />);
    expect(lastProps()).toMatchObject({ operator: false });
  });

  it('keeps a bare legacy is_admin row or a stray owner role to its grants', () => {
    // Only the platform account is the owner (migration 335); anything else that
    // claims full reach resolves to a scoped admin.
    for (const claim of [{ is_admin: true }, { admin_role: 'owner' }]) {
      mockProfile = { ...account, ...claim };
      const ungranted = render(<FeedbackHost />);
      expect(lastProps()).toMatchObject({ operator: false });
      ungranted.unmount();
    }

    mockProfile = { ...account, is_admin: true, admin_modules: { feedback: 'view' } };
    render(<FeedbackHost />);
    expect(lastProps()).toMatchObject({ operator: true });
  });

  it('never gives a guest session the task form', () => {
    mockProfile = {
      ...account,
      email: 'admin@linearbits.com',
      is_anonymous: true,
      admin_role: 'owner',
    };
    render(<FeedbackHost />);
    expect(lastProps()).toMatchObject({ operator: false });
  });
});
