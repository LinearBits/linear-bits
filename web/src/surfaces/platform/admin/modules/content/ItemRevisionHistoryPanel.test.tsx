/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ItemRevisionHistoryPanel } from './ItemRevisionHistoryPanel';
import type { ContentAdminModel } from './useContentAdminModel';

afterEach(cleanup);

describe('ItemRevisionHistoryPanel', () => {
  it('loads an old revision without rolling contentVersion back to its number', () => {
    const itemDraft = {
      title: 'Current title',
      contentVersion: '4',
    } as ContentAdminModel['itemDraft'];
    const setItemDraft = vi.fn();
    const model = {
      canEditContent: true,
      guardDiscard: (run: () => void) => run(),
      itemDraft,
      setItemDraft,
      itemRevisions: [
        {
          id: 'rev-2',
          action: 'updated',
          contentVersion: '2',
          createdAt: '2026-10-01T00:00:00Z',
          snapshot: { title: 'Old title', content_version: '2' },
        },
      ],
      toast: vi.fn(),
    } as unknown as ContentAdminModel;

    render(<ItemRevisionHistoryPanel model={model} onDraftRestored={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Load this version/ }));

    const update = setItemDraft.mock.calls[0]![0] as (
      draft: ContentAdminModel['itemDraft'],
    ) => ContentAdminModel['itemDraft'];
    expect(update(itemDraft)).toMatchObject({ title: 'Old title', contentVersion: '4' });
  });
});
