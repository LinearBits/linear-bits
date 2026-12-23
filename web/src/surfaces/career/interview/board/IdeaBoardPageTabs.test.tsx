/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IdeaBoardPageTabs } from './IdeaBoardPageTabs';
import type { IdeaBoardPage } from './ideaBoardPages';
import { SIMILARITY_PAGE } from './problemCanvasFamilyIds';

afterEach(cleanup);

const PAGES: IdeaBoardPage[] = Array.from({ length: 7 }, (_, index) => ({
  id: index ? `p${index + 1}` : 'main',
  title: `Page ${index + 1}`,
  order: index,
}));

function Tabs({ studyCanvas = false }: { studyCanvas?: boolean }) {
  const [active, setActive] = useState('main');
  return (
    <IdeaBoardPageTabs
      pages={PAGES}
      studyCanvas={studyCanvas}
      activePage={active}
      counts={new Map()}
      canEdit
      canDelete
      onSelect={setActive}
      onAdd={vi.fn()}
      onRename={vi.fn()}
      onMove={vi.fn()}
      onDuplicate={vi.fn()}
      onRemove={vi.fn()}
    />
  );
}

describe('IdeaBoardPageTabs', () => {
  it('labels the study pages with distinct icons', () => {
    const pages: IdeaBoardPage[] = [
      { id: 'main', title: 'Study', order: 0 },
      { id: SIMILARITY_PAGE, title: 'Similarity', order: 1 },
    ];
    render(
      <IdeaBoardPageTabs
        pages={pages}
        activePage="main"
        counts={new Map()}
        canEdit
        canDelete
        studyCanvas
        trailing={
          <button tabIndex={0} type="button">
            View switch
          </button>
        }
        onSelect={vi.fn()}
        onAdd={vi.fn()}
        onRename={vi.fn()}
        onMove={vi.fn()}
        onDuplicate={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    for (const name of ['Study', 'Similarity']) {
      expect(screen.getByRole('tab', { name }).querySelector('svg')).not.toBeNull();
    }
    expect(screen.getByRole('button', { name: 'View switch' })).toBeTruthy();
  });

  it('keeps study page icons when a tab moves out of the overflow menu', () => {
    render(<Tabs studyCanvas />);
    fireEvent.click(screen.getByRole('button', { name: '4 more pages' }));
    const item = screen.getByRole('menuitem', { name: 'Page 4' });
    expect(item.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    fireEvent.click(item);
    const tab = screen.getByRole('tab', { name: 'Page 4', selected: true });
    expect(tab.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
  });

  it('keeps focus on the tab when arrowing onto a page behind the overflow', () => {
    render(<Tabs />);
    screen.getByRole('tab', { name: /Page 3/ }).focus();
    fireEvent.keyDown(screen.getByRole('tab', { name: /Page 3/ }), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: /Page 4/ }));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: /Page 5/ }));
    expect(screen.queryByRole('tab', { name: /Page 4/ })).toBeNull();
  });
});
