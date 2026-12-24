import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeSimpleLineDiff } from './AuditDiffViewer';
import { BannerStack, BannerStackCard, BannerStackProvider, useBannerStack } from './BannerStack';
import { KeyboardShortcut } from './ChromePolish';
import { FormItemLayout } from './FormCard';
import { SkipToContent } from './SkipToContent';

afterEach(cleanup);

/** Regression tests for behaviour fixed while auditing the adopted Supabase primitives. */

describe('computeSimpleLineDiff', () => {
  it('aligns on common lines so one insertion is one added line', () => {
    const diff = computeSimpleLineDiff('a\nb\nc', 'new\na\nb\nc');
    expect(diff.filter((l) => l.kind !== 'unchanged')).toEqual([{ kind: 'added', text: 'new' }]);
    expect(diff.filter((l) => l.kind === 'unchanged').map((l) => l.text)).toEqual(['a', 'b', 'c']);
  });

  it('reports a replaced middle line as one removal and one addition', () => {
    const diff = computeSimpleLineDiff('a\nb\nc', 'a\nB\nc');
    expect(diff).toEqual([
      { kind: 'unchanged', text: 'a' },
      { kind: 'removed', text: 'b' },
      { kind: 'added', text: 'B' },
      { kind: 'unchanged', text: 'c' },
    ]);
  });
});

describe('BannerStack dismissal', () => {
  it('calls onDismiss exactly once under StrictMode', () => {
    const onDismiss = vi.fn();
    function Seeder() {
      const { addBanner, dismissBanner } = useBannerStack();
      return (
        <>
          <button
            tabIndex={0}
            type="button"
            onClick={() =>
              addBanner({
                id: 'n1',
                onDismiss,
                content: <BannerStackCard title="Heads up" />,
              })
            }
          >
            add
          </button>
          <button tabIndex={0} type="button" onClick={() => dismissBanner('n1')}>
            dismiss
          </button>
        </>
      );
    }
    render(
      <StrictMode>
        <BannerStackProvider>
          <Seeder />
          <BannerStack />
        </BannerStackProvider>
      </StrictMode>,
    );
    fireEvent.click(screen.getByText('add'));
    fireEvent.click(screen.getByText('dismiss'));
    fireEvent.click(screen.getByText('dismiss'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('SkipToContent', () => {
  it('moves focus to the hash target and makes it programmatically focusable', () => {
    render(
      <>
        <SkipToContent href="#main-content" />
        <main id="main-content">content</main>
      </>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Skip to content' }));
    const main = document.getElementById('main-content')!;
    expect(main.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(main);
  });
});

describe('FormItemLayout', () => {
  it('describes its control with the description and error and marks it invalid', () => {
    render(
      <FormItemLayout
        label="Display name"
        htmlFor="name"
        description="Shown on your profile"
        error="Required"
      >
        <input id="name" />
      </FormItemLayout>,
    );
    const input = screen.getByLabelText('Display name');
    const ids = (input.getAttribute('aria-describedby') ?? '').split(' ');
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toEqual([
      'Shown on your profile',
      'Required',
    ]);
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });
});

describe('KeyboardShortcut preformatted', () => {
  it('renders labels verbatim instead of re-mapping Shift/Alt', () => {
    render(<KeyboardShortcut keys={['Ctrl', 'Shift', 'K']} preformatted />);
    expect(screen.getByText('Ctrl Shift K')).toBeTruthy();
  });
});
