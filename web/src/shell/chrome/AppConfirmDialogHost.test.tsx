// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAppQuestionOpen, requestAlert, requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { AppConfirmDialogHost } from './AppConfirmDialogHost';

afterEach(() => {
  cleanup();
  resetAccountSessionForTests();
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

function askPlain(title: string) {
  const answer = vi.fn();
  act(() => {
    void requestConfirm({ title, body: 'Sure?', confirmLabel: 'Go', cancelLabel: 'Stay' }).then(
      answer,
    );
  });
  return answer;
}

const dialog = (name: string) => screen.findByRole('alertdialog', { name });
const button = (name: string) => screen.getByRole('button', { name });
const gone = () => waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());

describe('questions asked at the same time', () => {
  it('shows them one by one and gives each its own answer once', async () => {
    render(<AppConfirmDialogHost />);
    const [first, second, third] = [askPlain('One'), askPlain('Two'), askPlain('Three')];
    await dialog('One');
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
    fireEvent.click(button('Go'));
    await dialog('Two');
    expect(second).not.toHaveBeenCalled();
    fireEvent.click(button('Stay'));
    await dialog('Three');
    fireEvent.click(button('Go'));
    await gone();
    expect(first).toHaveBeenCalledExactlyOnceWith(true);
    expect(second).toHaveBeenCalledExactlyOnceWith(false);
    expect(third).toHaveBeenCalledExactlyOnceWith(true);
    expect(isAppQuestionOpen()).toBe(false);
  });

  it('never lets a double click answer the next question', async () => {
    render(<AppConfirmDialogHost />);
    const [first, second] = [askPlain('One'), askPlain('Two')];
    await dialog('One');
    const go = button('Go');
    act(() => {
      go.click();
      go.click();
    });
    await dialog('Two');
    expect(first).toHaveBeenCalledExactlyOnceWith(true);
    expect(second).not.toHaveBeenCalled();
  });

  it('starts every question on Cancel, not on the button just pressed', async () => {
    render(<AppConfirmDialogHost />);
    askPlain('One');
    askPlain('Two');
    await dialog('One');
    button('Go').focus();
    fireEvent.click(button('Go'));
    await dialog('Two');
    expect(document.activeElement).toBe(button('Stay'));
  });

  it('can ask again from the answer to the last one', async () => {
    render(<AppConfirmDialogHost />);
    const done = vi.fn();
    act(() => {
      void requestConfirm({ title: 'One', body: 'Sure?', confirmLabel: 'Go' })
        .then((yes) => yes && requestConfirm({ title: 'Two', body: 'Sure?', confirmLabel: 'Go' }))
        .then(done);
    });
    await dialog('One');
    fireEvent.click(button('Go'));
    await dialog('Two');
    fireEvent.click(button('Go'));
    await waitFor(() => expect(done).toHaveBeenCalledExactlyOnceWith(true));
    await gone();
  });
});

describe('leaving a question', () => {
  it.each([
    ['Cancel', () => fireEvent.click(button('Stay'))],
    ['Escape', () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' })],
    ['the backdrop', () => fireEvent.click(button('Close'))],
  ])('is a single no through %s, and focus goes back', async (_way, leave) => {
    render(
      <>
        <button type="button" tabIndex={0}>
          Opener
        </button>
        <AppConfirmDialogHost />
      </>,
    );
    button('Opener').focus();
    const answer = askPlain('One');
    await dialog('One');
    expect(document.activeElement).toBe(button('Stay'));
    leave();
    await gone();
    expect(answer).toHaveBeenCalledExactlyOnceWith(false);
    expect(document.activeElement).toBe(button('Opener'));
  });

  it('returns focus to the opener after the last of several, typed ones included', async () => {
    render(
      <>
        <button type="button" tabIndex={0}>
          Opener
        </button>
        <AppConfirmDialogHost />
      </>,
    );
    button('Opener').focus();
    askPlain('One');
    const typed = ask('Name', 'Two');
    await dialog('One');
    fireEvent.click(button('Go'));
    await waitFor(async () => expect(document.activeElement).toBe(await field()));
    fireEvent.change(await field(), { target: { value: 'Name' } });
    await submit();
    await waitFor(() => expect(typed).toHaveBeenCalledExactlyOnceWith(true));
    expect(document.activeElement).toBe(button('Opener'));
  });

  it('finishes a notice however it is closed', async () => {
    render(<AppConfirmDialogHost />);
    const done = vi.fn();
    act(() => void requestAlert({ title: 'Saved', body: 'All good.' }).then(done));
    await dialog('Saved');
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
  });
});

describe('when the account changes', () => {
  const account = (id: string | null, anonymous = false) =>
    act(() => publishAccountSession({ id, anonymous }));

  it.each([
    ['signs out', null],
    ['is replaced by another', 'account-b'],
  ])('answers no to everything when an account %s', async (_how, next) => {
    account('account-a');
    render(<AppConfirmDialogHost />);
    const [first, second] = [askPlain('One'), ask('Name', 'Two')];
    await dialog('One');
    account(next);
    await gone();
    expect(first).toHaveBeenCalledExactlyOnceWith(false);
    expect(second).toHaveBeenCalledExactlyOnceWith(false);
    expect(isAppQuestionOpen()).toBe(false);
    const later = askPlain('Three');
    await dialog('Three');
    fireEvent.click(button('Go'));
    await waitFor(() => expect(later).toHaveBeenCalledExactlyOnceWith(true));
  });

  it('keeps the question when a guest signs in', async () => {
    account('guest-1', true);
    render(<AppConfirmDialogHost />);
    const answer = askPlain('One');
    await dialog('One');
    account('account-a');
    expect(answer).not.toHaveBeenCalled();
    fireEvent.click(button('Go'));
    await waitFor(() => expect(answer).toHaveBeenCalledExactlyOnceWith(true));
  });
});
