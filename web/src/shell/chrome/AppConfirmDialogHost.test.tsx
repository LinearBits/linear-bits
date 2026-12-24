// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAppQuestionOpen, requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { AppConfirmDialogHost } from './AppConfirmDialogHost';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function ask(confirmText: string | null | undefined, title = 'Delete article?') {
  const answer = vi.fn();
  act(() => {
    void requestConfirm({ title, body: 'Gone.', confirmLabel: 'Delete', confirmText }).then(answer);
  });
  return answer;
}

const field = () => screen.findByRole<HTMLInputElement>('textbox');
const submit = async () => fireEvent.submit((await field()).closest('form')!);

describe('a typed question from anywhere in the app', () => {
  it('answers yes only to the asked-for text', async () => {
    render(<AppConfirmDialogHost />);
    const answer = ask('Memory Essay');
    for (const wrong of ['', '   ', 'memory essay', 'Memory']) {
      fireEvent.change(await field(), { target: { value: wrong } });
      await submit();
    }
    expect(answer).not.toHaveBeenCalled();
    fireEvent.change(await field(), { target: { value: 'Memory Essay' } });
    await submit();
    await waitFor(() => expect(answer).toHaveBeenCalledWith(true));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it.each([[''], ['  '], [null], [undefined]])(
    'still asks for typing when the name is %j',
    async (name) => {
      render(<AppConfirmDialogHost />);
      const answer = ask(name);
      await submit();
      expect(answer).not.toHaveBeenCalled();
      fireEvent.change(await field(), { target: { value: 'confirm' } });
      await submit();
      await waitFor(() => expect(answer).toHaveBeenCalledWith(true));
    },
  );

  it('starts the next question empty and answers no on Cancel', async () => {
    render(<AppConfirmDialogHost />);
    const first = ask('Same name');
    const second = ask('Same name');
    fireEvent.change(await field(), { target: { value: 'Same name' } });
    await submit();
    await waitFor(() => expect(first).toHaveBeenCalledWith(true));
    expect((await field()).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(second).toHaveBeenCalledWith(false));
  });

  it('is a no where nothing can ask for typing', async () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    expect(await requestConfirm({ body: 'Delete?', confirmText: 'Name' })).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
    expect(await requestConfirm({ body: 'Discard?' })).toBe(true);
  });

  it('answers no to everything still waiting when it goes away', async () => {
    const { unmount } = render(<AppConfirmDialogHost />);
    const [first, second] = [ask('One'), ask('Two')];
    expect(isAppQuestionOpen()).toBe(true);
    unmount();
    await waitFor(() => expect(second).toHaveBeenCalledWith(false));
    expect(first).toHaveBeenCalledExactlyOnceWith(false);
    expect(isAppQuestionOpen()).toBe(false);
  });
});
