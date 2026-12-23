/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';

const mocks = vi.hoisted(() => ({
  auth: { loading: false, isAnonymous: true } as { loading: boolean; isAnonymous: boolean } | null,
  signedInHint: false,
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => mocks.auth }));
vi.mock('@/store/auth/signedInHint', () => ({
  canSpeculateSignedInSession: (auth: { loading: boolean }) =>
    auth.loading === true && mocks.signedInHint,
}));
vi.mock('@/shell/auth/LocalSaveNotice', () => ({
  LocalSaveNotice: ({
    feature,
    floating,
    floatingClassName,
  }: {
    feature: string;
    floating: boolean;
    floatingClassName?: string;
  }) => (
    <div
      data-testid="local-save-notice"
      data-floating={String(floating)}
      data-anchor={floatingClassName}
    >
      {feature}
    </div>
  ),
}));

import { InterviewLocalSaveNotice } from './InterviewLocalSaveNotice';
import { clearGuestInviteToken, latchGuestInviteToken } from '@/store/session/guestInviteToken';
import { setAudiencePreview, setScreenSafe } from './boardShareView';

describe('InterviewLocalSaveNotice', () => {
  beforeEach(() => {
    mocks.auth = { loading: false, isAnonymous: true };
    mocks.signedInHint = false;
    clearGuestInviteToken();
    setAudiencePreview(false);
    setScreenSafe(false);
    window.history.replaceState(null, '', '/interview');
  });

  it('docks the notice for an anonymous host on their own board', () => {
    render(<InterviewLocalSaveNotice candidateView={false} stageMode={false} />);
    const notice = screen.getByTestId('local-save-notice');
    expect(notice.textContent).toBe('the collaboration board');
    expect(notice.getAttribute('data-floating')).toBe('true');
    expect(notice.getAttribute('data-anchor')).toContain('--board-footer-reserve');
  });

  it('stays out of a signed-in host’s way', () => {
    mocks.auth = { loading: false, isAnonymous: false };
    render(<InterviewLocalSaveNotice candidateView={false} stageMode={false} />);
    expect(screen.queryByTestId('local-save-notice')).toBeNull();
  });

  it('stays quiet for a hinted returning host while identity settles', () => {
    mocks.auth = { loading: true, isAnonymous: true };
    mocks.signedInHint = true;
    render(<InterviewLocalSaveNotice candidateView={false} stageMode={false} />);
    expect(screen.queryByTestId('local-save-notice')).toBeNull();
  });

  it('docks for a cold visitor with no sign-in hint while identity settles', () => {
    mocks.auth = { loading: true, isAnonymous: true };
    render(<InterviewLocalSaveNotice candidateView={false} stageMode={false} />);
    expect(screen.getByTestId('local-save-notice')).toBeTruthy();
  });

  it('is hidden while an invite token is latched, before the candidate view is known', () => {
    latchGuestInviteToken('tok-123');
    render(<InterviewLocalSaveNotice candidateView={false} stageMode={false} />);
    expect(screen.queryByTestId('local-save-notice')).toBeNull();
  });

  it('is hidden on a cold load of an invite link, before anything is latched', () => {
    window.history.replaceState(
      null,
      '',
      '/interview?room=ABCD&sessionKind=interview#guestToken=tok-url',
    );
    render(<InterviewLocalSaveNotice candidateView={false} stageMode={false} />);
    expect(screen.queryByTestId('local-save-notice')).toBeNull();
  });

  it('is hidden for an invited candidate and in stage mode', () => {
    const { rerender } = render(
      <InterviewLocalSaveNotice candidateView={true} stageMode={false} />,
    );
    expect(screen.queryByTestId('local-save-notice')).toBeNull();
    rerender(<InterviewLocalSaveNotice candidateView={false} stageMode={true} />);
    expect(screen.queryByTestId('local-save-notice')).toBeNull();
  });

  it('is hidden while presenting or previewing the audience view', () => {
    const runtime = createTestRuntime();
    const ui = (
      <RuntimeProvider runtime={runtime}>
        <InterviewLocalSaveNotice candidateView={false} stageMode={false} />
      </RuntimeProvider>
    );
    const { rerender } = render(ui);
    expect(screen.getByTestId('local-save-notice')).toBeTruthy();
    setScreenSafe(true, runtime);
    rerender(ui);
    expect(screen.queryByTestId('local-save-notice')).toBeNull();
    setScreenSafe(false, runtime);
    setAudiencePreview(true, runtime);
    rerender(ui);
    expect(screen.queryByTestId('local-save-notice')).toBeNull();
  });
});
