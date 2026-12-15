// @vitest-environment happy-dom
import { createElement, type ComponentType } from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import journalModule from '@linearbits/ext-study-journal';
import {
  DEFAULT_PLATFORM_CONTEXT,
  PlatformContextProvider,
  PlatformHostProvider,
} from '@linearbits/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { accountLocalKey } from '@/lib/persistence/accountCloudStorage';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { createPlatformHost } from './createPlatformHost';

const baseKey = 'linear-pad:ext:study-journal:entries';
const entry = (owner: string) => ({
  itemId: 'two-sum',
  language: 'python',
  takeaway: `${owner}'s private note`,
  invariantNote: '',
  verifiedSolves: 1,
  createdAt: '2026-12-03T00:00:00Z',
  updatedAt: '2026-12-03T00:00:00Z',
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function hostForA(fetchImpl: typeof fetch, notify = vi.fn()) {
  publishAccountSession({ id: 'account-a', anonymous: false });
  return createPlatformHost(
    {
      viewer: { signedIn: true, displayName: 'A', staff: false },
      navigate: vi.fn(),
      notify,
      isFlagEnabled: () => true,
      fetchImpl,
    },
    'study-journal',
  );
}

function switchToB() {
  publishAccountSession({ id: 'account-b', anonymous: false });
  localStorage.setItem(accountLocalKey(baseKey), JSON.stringify([entry('B')]));
}

function expectBUnchanged() {
  expect(JSON.parse(localStorage.getItem(accountLocalKey(baseKey, 'account-b')) ?? 'null')).toEqual(
    [entry('B')],
  );
}

function renderJournal(Component: ComponentType, host: ReturnType<typeof hostForA>) {
  return render(
    createElement(PlatformHostProvider, {
      value: host,
      children: createElement(PlatformContextProvider, {
        value: { ...DEFAULT_PLATFORM_CONTEXT, problemId: 'two-sum', language: 'python' },
        children: createElement(Component),
      }),
    }),
  );
}

describe('Study Journal platform-host account boundary', () => {
  beforeEach(() => {
    resetAccountSessionForTests();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetAccountSessionForTests();
    localStorage.clear();
  });

  it('does not put A journal data in B storage when the list response body finishes after switching', async () => {
    const body = deferred<unknown>();
    const startedReading = deferred<void>();
    const response = Response.json({});
    vi.spyOn(response, 'json').mockImplementation(() => {
      startedReading.resolve();
      return body.promise;
    });
    const host = hostForA(vi.fn().mockResolvedValue(response));
    const { default: Drawer } = await journalModule.studioActions![0]!.load();
    const view = renderJournal(Drawer, host);
    await startedReading.promise;
    switchToB();
    body.resolve({ entries: [entry('A')] });
    await view.findByRole('alert');
    expectBUnchanged();
  });

  it('does not put A journal data in B storage when the save response body finishes after switching', async () => {
    const body = deferred<unknown>();
    const startedReading = deferred<void>();
    const response = Response.json({});
    vi.spyOn(response, 'json').mockImplementation(() => {
      startedReading.resolve();
      return body.promise;
    });
    const notify = vi.fn();
    const host = hostForA(
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ entries: [entry('A')] }))
        .mockResolvedValue(response),
      notify,
    );
    const { default: Drawer } = await journalModule.studioActions![0]!.load();
    const view = renderJournal(Drawer, host);
    await view.findByDisplayValue("A's private note");
    fireEvent.change(view.getByRole('textbox', { name: 'Studio takeaway' }), {
      target: { value: 'A changed private note' },
    });
    const saveButton = view.getByRole('button', { name: 'Save note' });
    fireEvent.click(saveButton);
    await startedReading.promise;
    switchToB();
    body.resolve({ entry: entry('A') });
    await waitFor(() => expect(notify).toHaveBeenCalled());
    expectBUnchanged();
  });

  it('does not delete B note when an A delete response finishes after switching', async () => {
    const response = deferred<Response>();
    const startedDeleting = deferred<void>();
    const notify = vi.fn();
    const host = hostForA(
      vi.fn((_input, init) => {
        if (init?.method === 'DELETE') {
          startedDeleting.resolve();
          return response.promise;
        }
        return Promise.resolve(Response.json({ entries: [entry('A')] }));
      }),
      notify,
    );
    const { default: HomePage } = await journalModule.pages![0]!.load!();
    const view = renderJournal(HomePage, host);
    fireEvent.click(await view.findByRole('button', { name: 'Delete two-sum' }));
    const deleteButton = await view.findByRole('button', { name: 'Delete entry' });
    fireEvent.click(deleteButton);
    await startedDeleting.promise;
    switchToB();
    response.resolve(new Response(null, { status: 204 }));
    await waitFor(() => expect(notify).toHaveBeenCalled());
    expectBUnchanged();
  });
});
