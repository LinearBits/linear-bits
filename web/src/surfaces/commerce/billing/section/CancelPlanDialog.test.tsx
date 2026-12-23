// @vitest-environment happy-dom

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fetchCancelOffers: vi.fn(),
  postCancelIntent: vi.fn(),
}));
vi.mock('@/platform', () => ({
  fetchCancelOffers: api.fetchCancelOffers,
  postCancelIntent: api.postCancelIntent,
}));

const { CancelPlanDialog } = await import('./CancelPlanDialog');

describe('CancelPlanDialog', () => {
  beforeEach(() => {
    api.fetchCancelOffers.mockReset();
    api.fetchCancelOffers.mockResolvedValue({
      ok: true,
      status: 200,
      data: { offers: ['switch_yearly', 'discount'] },
    });
    api.postCancelIntent.mockReset();
    api.postCancelIntent.mockResolvedValue({
      ok: true,
      status: 200,
      data: { recorded: true, offer_applied: false },
    });
  });

  it('asks for a reason before any of the three exits open', async () => {
    const onPortal = vi.fn();
    render(
      <CancelPlanDialog open planName="Pro" onClose={vi.fn()} onContinueToPortal={onPortal} />,
    );
    const cancel = await screen.findByRole('button', { name: 'Continue to cancel' });
    expect(cancel.hasAttribute('disabled')).toBe(true);
    expect(await screen.findByRole('button', { name: 'Keep Pro at a discount' })).toBeTruthy();

    fireEvent.click(screen.getByLabelText('I am not using it enough'));
    fireEvent.change(screen.getByLabelText(/Anything we should fix/), {
      target: { value: '  more Java  ' },
    });
    await act(async () => {
      fireEvent.click(cancel);
    });

    expect(api.postCancelIntent).toHaveBeenCalledWith({
      reason: 'not_using',
      note: 'more Java',
      offer: '',
    });
    expect(onPortal).toHaveBeenCalledTimes(1);
  });

  it('keeps the plan in place when the discount applies', async () => {
    api.postCancelIntent.mockResolvedValue({
      ok: true,
      status: 200,
      data: { recorded: true, offer_applied: true },
    });
    const onPortal = vi.fn();
    render(
      <CancelPlanDialog open planName="Pro" onClose={vi.fn()} onContinueToPortal={onPortal} />,
    );
    fireEvent.click(await screen.findByLabelText('It costs more than I want to spend'));
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Keep Pro at a discount' }));
    });

    expect(api.postCancelIntent).toHaveBeenCalledWith({
      reason: 'too_expensive',
      note: '',
      offer: 'discount',
    });
    expect(await screen.findByText('Your Pro plan stays, at the discount')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Done' }));
    expect(onPortal).not.toHaveBeenCalled();
  });

  it('says so when the discount could not be applied and changes nothing', async () => {
    api.postCancelIntent.mockResolvedValue({
      ok: false,
      status: 502,
      error: 'The discount could not be applied just now. Nothing about your plan changed.',
    });
    render(<CancelPlanDialog open planName="Pro" onClose={vi.fn()} onContinueToPortal={vi.fn()} />);
    fireEvent.click(await screen.findByLabelText('Something else'));
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Keep Pro at a discount' }));
    });
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not be applied/);
    expect(document.activeElement).toBe(screen.getByRole('alert'));
  });

  it('hides the discount when the deployment has no coupon', async () => {
    api.fetchCancelOffers.mockResolvedValue({
      ok: true,
      status: 200,
      data: { offers: ['switch_yearly'] },
    });
    render(<CancelPlanDialog open planName="Pro" onClose={vi.fn()} onContinueToPortal={vi.fn()} />);
    await waitFor(() => expect(api.fetchCancelOffers).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Keep Pro at a discount' })).toBeNull();
    expect(
      await screen.findByRole('button', { name: 'Review yearly option in portal' }),
    ).toBeTruthy();
  });

  it('waits for a fresh offer response before showing a yearly switch', async () => {
    const props = {
      planName: 'Pro',
      onClose: vi.fn(),
      onContinueToPortal: vi.fn(),
    };
    const { rerender } = render(<CancelPlanDialog open {...props} />);
    expect(
      await screen.findByRole('button', { name: 'Review yearly option in portal' }),
    ).toBeTruthy();

    rerender(<CancelPlanDialog open={false} {...props} />);
    api.fetchCancelOffers.mockReturnValue(new Promise(() => undefined));
    rerender(<CancelPlanDialog open {...props} />);
    expect(screen.queryByRole('button', { name: 'Review yearly option in portal' })).toBeNull();
  });

  it('does not open the portal after Escape is pressed, and ignores Escape mid-request', async () => {
    let finish!: (value: unknown) => void;
    api.postCancelIntent.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const onPortal = vi.fn();
    const onClose = vi.fn();
    const view = render(
      <CancelPlanDialog open planName="Pro" onClose={onClose} onContinueToPortal={onPortal} />,
    );
    fireEvent.click(await screen.findByLabelText('I am done interviewing'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue to cancel' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    // The host closed the dialog anyway before the intent answered.
    view.rerender(
      <CancelPlanDialog
        open={false}
        planName="Pro"
        onClose={onClose}
        onContinueToPortal={onPortal}
      />,
    );
    await act(async () => {
      finish({ ok: true, status: 200, data: { recorded: true, offer_applied: false } });
    });
    expect(onPortal).not.toHaveBeenCalled();
  });

  it('never redirects a newly opened dialog from a previous submission', async () => {
    let finish!: (value: unknown) => void;
    api.postCancelIntent.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const props = { planName: 'Pro', onClose: vi.fn(), onContinueToPortal: vi.fn() };
    const view = render(<CancelPlanDialog {...props} open />);
    fireEvent.click(await screen.findByLabelText('Something else'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue to cancel' }));
    expect(screen.getByRole('dialog').getAttribute('aria-busy')).toBe('true');
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).disabled).toBe(true);
    view.rerender(<CancelPlanDialog {...props} open={false} />);
    view.rerender(<CancelPlanDialog {...props} open />);
    await act(async () => {
      finish({ ok: true, status: 200, data: { recorded: true, offer_applied: false } });
    });
    expect(props.onContinueToPortal).not.toHaveBeenCalled();
    expect(api.postCancelIntent).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog').getAttribute('aria-busy')).toBe('false');
  });

  it('tells the host when the retention discount lands so it can refresh billing', async () => {
    api.postCancelIntent.mockResolvedValue({
      ok: true,
      status: 200,
      data: { recorded: true, offer_applied: true },
    });
    const onKept = vi.fn();
    render(
      <CancelPlanDialog
        open
        planName="Pro"
        onClose={vi.fn()}
        onContinueToPortal={vi.fn()}
        onKept={onKept}
      />,
    );
    fireEvent.click(await screen.findByLabelText('It costs more than I want to spend'));
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Keep Pro at a discount' }));
    });
    expect(onKept).toHaveBeenCalledTimes(1);
  });

  it('still hands over to the portal when the feedback write fails', async () => {
    api.postCancelIntent.mockResolvedValue({ ok: false, status: 503, error: 'down' });
    const onPortal = vi.fn();
    render(
      <CancelPlanDialog open planName="Pro" onClose={vi.fn()} onContinueToPortal={onPortal} />,
    );
    fireEvent.click(await screen.findByLabelText('I am done interviewing'));
    await act(async () => {
      fireEvent.click(
        await screen.findByRole('button', { name: 'Review yearly option in portal' }),
      );
    });
    expect(onPortal).toHaveBeenCalledTimes(1);
  });
});
