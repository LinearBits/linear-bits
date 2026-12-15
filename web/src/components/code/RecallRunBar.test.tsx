// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const run = vi.fn();
const prepareFailure = vi.hoisted(() => ({ error: null as string | null }));

vi.mock('@/lib/run', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/run')>();
  return {
    ...actual,
    prepareSnippetRun: (...args: Parameters<typeof actual.prepareSnippetRun>) =>
      prepareFailure.error
        ? { ok: false as const, error: prepareFailure.error }
        : actual.prepareSnippetRun(...args),
    useCodeRunner: () => ({ running: false, result: null, run, clear: vi.fn() }),
    useRunnableLang: () => ({ runnable: true, disabledReason: '' }),
  };
});

import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { RecallRunBar, type RecallRunLock } from './RecallRunBar';

const RUN_LOCK: RecallRunLock = {
  wrapGlyph: (glyph) => <ProLockGlyph locked>{glyph}</ProLockGlyph>,
  srSuffix: PRO_LOCK_SR_SUFFIX,
};

describe('RecallRunBar wallet check', () => {
  it('does not start a sandbox run when the wallet refuses', () => {
    run.mockClear();
    const beforeRun = vi.fn(() => false);
    render(
      <RecallRunBar
        lang="go"
        getCode={() => 'func main() {}'}
        progress={null}
        beforeRun={beforeRun}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run your attempt (⌘⏎)' }));
    expect(beforeRun).toHaveBeenCalledOnce();
    expect(run).not.toHaveBeenCalled();
  });

  it('names the problem and account on the run request', () => {
    run.mockClear();
    render(
      <RecallRunBar
        lang="go"
        getCode={() => 'func main() {}'}
        progress={null}
        meterProblemId="two-sum"
        expectedProfileId="user-1"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run your attempt (⌘⏎)' }));
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({ meterProblemId: 'two-sum', expectedProfileId: 'user-1' }),
    );
  });

  it('starts the sandbox run when the wallet allows it', () => {
    run.mockClear();
    render(
      <RecallRunBar
        lang="go"
        getCode={() => 'func main() {}'}
        progress={null}
        beforeRun={() => true}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run your attempt (⌘⏎)' }));
    expect(run).toHaveBeenCalledOnce();
  });

  it('disables Run while the wallet has not answered', () => {
    run.mockClear();
    const beforeRun = vi.fn(() => false);
    render(
      <RecallRunBar
        lang="go"
        getCode={() => 'func main() {}'}
        progress={null}
        beforeRun={beforeRun}
        runHoldReason="Checking your tokens…"
      />,
    );
    const button = screen.getByRole('button', { name: 'Checking your tokens…' });
    expect(button.hasAttribute('disabled')).toBe(true);
    fireEvent.click(button);
    expect(beforeRun).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it('shows why a draft could not be prepared instead of an empty drawer', () => {
    run.mockClear();
    prepareFailure.error = 'Could not build a runnable program.';
    try {
      render(<RecallRunBar lang="go" getCode={() => 'func main() {}'} progress={null} />);
      fireEvent.click(screen.getByRole('button', { name: 'Run your attempt (⌘⏎)' }));
      expect(run).not.toHaveBeenCalled();
      expect(screen.getByText('Could not build a runnable program.')).toBeTruthy();
    } finally {
      prepareFailure.error = null;
    }
  });

  it('keeps Play and pins the Pro lock to it while the plan holds Run', () => {
    run.mockClear();
    const beforeRun = vi.fn(() => false);
    render(
      <RecallRunBar
        lang="go"
        getCode={() => 'func main() {}'}
        progress={null}
        beforeRun={beforeRun}
        runLock={RUN_LOCK}
      />,
    );
    const button = screen.getByRole('button', { name: 'Run your attempt (⌘⏎) (locked)' });
    expect(button.querySelector('svg.lucide-play')).not.toBeNull();
    expect(button.querySelector('[data-pro-lock="lock"]')).not.toBeNull();
    expect(button.hasAttribute('disabled')).toBe(false);
    fireEvent.click(button);
    expect(beforeRun).toHaveBeenCalledOnce();
  });

  it('shows no lock when the host sets none', () => {
    render(<RecallRunBar lang="go" getCode={() => ''} progress={null} />);
    const button = screen.getByRole('button', { name: 'Run your attempt (⌘⏎)' });
    expect(button.querySelector('[data-pro-lock]')).toBeNull();
  });

  it('renders output inline when placement is header and outputHost is omitted', () => {
    run.mockClear();
    prepareFailure.error = 'Header inline fallback works.';
    try {
      render(<RecallRunBar lang="go" getCode={() => 'func main() {}'} progress={null} />);
      fireEvent.click(screen.getByRole('button', { name: 'Run your attempt (⌘⏎)' }));
      expect(screen.getByText('Header inline fallback works.')).toBeTruthy();
    } finally {
      prepareFailure.error = null;
    }
  });
});
