import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DialogStepFooter,
  DialogStepTabs,
  dialogTabPanelProps,
  useDialogTabs,
} from './DialogStudioTabs';

afterEach(cleanup);

describe('DialogStepTabs & DialogStepFooter', () => {
  it('renders architectural tab strip with subtitles, status, and roving arrow keys', () => {
    function Demo() {
      const tabs = useDialogTabs(['identity', 'region', 'team'] as const);
      return (
        <div>
          <DialogStepTabs
            idPrefix="demo"
            aria-label="Workspace sections"
            value={tabs.activeTab}
            onChange={tabs.setActiveTab}
            items={[
              {
                id: 'identity',
                label: 'Identity',
                description: '0 errors',
                status: 'error',
                info: 'Workspace name and subdomain',
              },
              {
                id: 'region',
                label: 'Region & Tax',
                description: '2 required',
                status: 'warning',
              },
              {
                id: 'team',
                label: 'Modules & Team',
                description: 'Optional',
                status: 'optional',
              },
            ]}
          />
          <div {...dialogTabPanelProps('demo', tabs.activeTab)}>Active panel: {tabs.activeTab}</div>
        </div>
      );
    }

    render(<Demo />);
    const identityTab = screen.getByRole('tab', { name: /Identity/i });
    const regionTab = screen.getByRole('tab', { name: /Region & Tax/i });
    const teamTab = screen.getByRole('tab', { name: /Modules & Team/i });

    expect(identityTab.getAttribute('aria-selected')).toBe('true');
    expect(identityTab.getAttribute('tabindex')).toBe('0');
    expect(regionTab.getAttribute('tabindex')).toBe('-1');
    expect(screen.getByRole('tabpanel', { name: /Identity/i }).textContent).toContain('identity');

    identityTab.focus();
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowRight' });
    expect(regionTab.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(regionTab);

    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'End' });
    expect(teamTab.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(teamTab);

    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'Home' });
    expect(identityTab.getAttribute('aria-selected')).toBe('true');
  });

  it('steps through Back, Next, early submit, and final submit in DialogStepFooter', () => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();

    function Wizard({ allowEarlySubmit = false }: { readonly allowEarlySubmit?: boolean }) {
      const ids = ['offer', 'eligibility', 'limits'] as const;
      const labels = { offer: 'Offer', eligibility: 'Eligibility', limits: 'Limits' } as const;
      const tabs = useDialogTabs(ids);
      return (
        <div>
          <span data-testid="active">{tabs.activeTab}</span>
          <DialogStepFooter
            stepIndex={tabs.stepIndex}
            stepCount={tabs.stepCount}
            nextStepLabel={tabs.nextTabId ? labels[tabs.nextTabId] : undefined}
            onBack={tabs.goBack}
            onNext={tabs.goNext}
            onCancel={onCancel}
            onSubmit={onSubmit}
            submitLabel="Create code"
            allowEarlySubmit={allowEarlySubmit}
          />
        </div>
      );
    }

    const { rerender } = render(<Wizard />);
    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Back/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Create code' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Next: Eligibility/i }));
    expect(screen.getByTestId('active').textContent).toBe('eligibility');
    expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Back/i })).toBeTruthy();

    rerender(<Wizard allowEarlySubmit />);
    expect(screen.getByRole('button', { name: 'Create code' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Next: Limits/i }));
    expect(screen.getByTestId('active').textContent).toBe('limits');
    expect(screen.getByText('Step 3 of 3')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Next/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Create code' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(screen.getByTestId('active').textContent).toBe('eligibility');
  });

  it('resets active tab when resetKey changes and respects onBeforeNext guard', () => {
    const onBeforeNext = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);

    function Guarded({ openKey }: { readonly openKey: number }) {
      const tabs = useDialogTabs(['a', 'b'] as const, { resetKey: openKey, onBeforeNext });
      return (
        <div>
          <span data-testid="tab">{tabs.activeTab}</span>
          <button type="button" onClick={tabs.goNext}>
            Next
          </button>
        </div>
      );
    }

    const { rerender } = render(<Guarded openKey={1} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('tab').textContent).toBe('a');

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('tab').textContent).toBe('b');

    rerender(<Guarded openKey={2} />);
    expect(screen.getByTestId('tab').textContent).toBe('a');
  });

  it('respects submitDisabled on early submit and preserves focus while submitting', () => {
    const onSubmit = vi.fn();
    const { rerender } = render(
      <DialogStepFooter
        stepIndex={0}
        stepCount={2}
        nextStepLabel="Details"
        onNext={vi.fn()}
        onSubmit={onSubmit}
        submitLabel="Save"
        allowEarlySubmit
        submitDisabled
      />,
    );
    const earlyBtn = screen.getByRole<HTMLButtonElement>('button', { name: 'Save' });
    expect(earlyBtn.disabled).toBe(true);

    rerender(
      <DialogStepFooter
        stepIndex={1}
        stepCount={2}
        onBack={vi.fn()}
        onSubmit={onSubmit}
        submitLabel="Save"
        submittingLabel="Saving…"
        submitting
      />,
    );
    const finalBtn = screen.getByRole<HTMLButtonElement>('button', { name: 'Saving…' });
    finalBtn.focus();
    expect(finalBtn.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(finalBtn);
  });
});
