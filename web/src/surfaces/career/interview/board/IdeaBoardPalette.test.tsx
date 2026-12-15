/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { IdeaBoardPalette } from './IdeaBoardPalette';
import { IDEA_PALETTE_FAVORITES_KEY, IDEA_PALETTE_RECENT_KEY } from './ideaNodeCatalog';

vi.mock('./appEntities/appEntityRegistry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./appEntities/appEntityRegistry')>();
  return {
    ...actual,
    searchAppEntities: async (query: string) =>
      query === 'kube'
        ? [
            {
              id: 'kubernetes',
              title: 'Kubernetes',
              detail: 'Tech skill',
              label: 'Tech skill',
              ref: { kind: 'app', type: 'skill', id: 'kubernetes', title: 'Kubernetes' },
            },
          ]
        : [],
  };
});

function renderPalette(overrides: Partial<Parameters<typeof IdeaBoardPalette>[0]> = {}) {
  const props = { open: true, onClose: vi.fn(), canEdit: true, onAdd: vi.fn(), ...overrides };
  const view = render(<IdeaBoardPalette {...props} />);
  return { ...props, ...view };
}

const group = (name: string) => screen.getByRole('group', { name });
const tile = (groupName: string, label: string) =>
  within(group(groupName)).getByRole('button', { name: label });
const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? '[]') as string[];
const searchbox = () => screen.getByRole('searchbox', { name: 'Search components' });
const search = (query: string) => fireEvent.change(searchbox(), { target: { value: query } });

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('IdeaBoardPalette (component search)', () => {
  it('renders nothing while closed', () => {
    renderPalette({ open: false });
    expect(screen.queryByRole('complementary', { name: 'Components' })).toBeNull();
  });

  it('opens with the search field focused and no category browse', () => {
    renderPalette();
    expect(screen.getByRole('complementary', { name: 'Components' })).toBeTruthy();
    expect(document.activeElement).toBe(searchbox());
    // Browsing lives in the dock: an empty search lists nothing to scroll through.
    expect(screen.queryAllByRole('group')).toHaveLength(0);
    expect(screen.getByRole('status').textContent).toContain('Find any card');
  });

  it('fills the field from a suggestion chip', () => {
    renderPalette();
    fireEvent.click(screen.getByRole('button', { name: 'kpi' }));
    expect((searchbox() as HTMLInputElement).value).toBe('kpi');
    expect(tile('Measure', 'KPI')).toBeTruthy();
  });

  it('finds every family by name, session tools included', () => {
    renderPalette();
    search('kpi');
    expect(tile('Measure', 'KPI')).toBeTruthy();
    search('sketch');
    expect(tile('Basics', 'Sketch')).toBeTruthy();
    search('timer');
    expect(within(group('Session tools')).getAllByRole('button').length).toBeGreaterThan(0);

    search('zzzz');
    expect(screen.getByRole('status').textContent).toContain('No components match');
    fireEvent.click(
      within(screen.getByRole('status')).getByRole('button', { name: 'Clear search' }),
    );
    expect((searchbox() as HTMLInputElement).value).toBe('');
  });

  it('lists app entities under its search and adds one as a native card', async () => {
    const { onAdd } = renderPalette();
    search('kube');
    fireEvent.click(await screen.findByRole('button', { name: /Kubernetes/ }));
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        action: {
          type: 'note',
          preset: expect.objectContaining({
            kind: 'app',
            referenceId: 'kubernetes',
            meta: { entity: 'skill' },
          }),
        },
      }),
    );
  });

  it('adds the top search result on Enter', () => {
    const { onAdd } = renderPalette();
    search('sketch');
    fireEvent.keyDown(searchbox(), { key: 'Enter' });
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ id: 'sketch' }));
  });

  it('adds on click and lists it under Recently used once the search is cleared', () => {
    const { onAdd } = renderPalette();
    search('code');
    fireEvent.click(tile('Basics', 'Code'));
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ id: 'code', label: 'Code' }));
    expect(stored(IDEA_PALETTE_RECENT_KEY)).toEqual(['code']);
    search('');
    expect(tile('Recently used', 'Code')).toBeTruthy();
  });

  it('does not add on a view-only board', () => {
    const { onAdd } = renderPalette({ canEdit: false });
    search('code');
    const code = tile('Basics', 'Code');
    expect(code.getAttribute('aria-disabled')).toBe('true');
    expect(code.getAttribute('draggable')).toBe('false');
    fireEvent.click(code);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('toggles a favourite, persists it and shows it on an empty search', () => {
    const first = renderPalette();
    search('kpi');
    const star = within(group('Measure')).getByRole('button', { name: 'Favourite KPI' });
    expect(star.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(star);
    expect(stored(IDEA_PALETTE_FAVORITES_KEY)).toEqual(['metric-kpi']);
    first.unmount();

    renderPalette();
    expect(tile('Favourites', 'KPI')).toBeTruthy();
    expect(
      within(group('Favourites'))
        .getByRole('button', { name: 'Favourite KPI' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('sets the stage drop payload when a tile is dragged', () => {
    renderPalette();
    const setData = vi.fn();
    const dataTransfer = { setData };
    search('code');
    const code = tile('Basics', 'Code');
    expect(code.getAttribute('draggable')).toBe('true');
    fireEvent.dragStart(code, { dataTransfer });
    expect(setData).toHaveBeenCalledWith('application/json', expect.any(String));
    const payload = JSON.parse(setData.mock.calls[0]![1] as string);
    expect(payload).toMatchObject({ type: 'note', kind: 'code', language: 'java' });

    setData.mockClear();
    search('section');
    fireEvent.dragStart(tile('Basics', 'Section'), { dataTransfer });
    expect(JSON.parse(setData.mock.calls[0]![1] as string)).toMatchObject({ type: 'section' });
    search('problem');
    expect(tile('Learning', 'Problem…').getAttribute('draggable')).toBe('false');
  });

  it('moves through results with arrow keys and adds with Enter', () => {
    const { onAdd } = renderPalette();
    search('tree');
    fireEvent.keyDown(searchbox(), { key: 'ArrowDown' });
    const first = document.activeElement as HTMLElement;
    expect(first.dataset.tileKey).toBeTruthy();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    const second = document.activeElement as HTMLElement;
    expect(second).not.toBe(first);
    fireEvent.keyDown(second, { key: 'Enter' });
    expect(onAdd).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(second, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(searchbox());
  });

  it('focuses search on / and closes on Escape', () => {
    const { onClose } = renderPalette();
    search('code');
    const code = tile('Basics', 'Code');
    code.focus();
    fireEvent.keyDown(document.body, { key: '/' });
    expect(document.activeElement).toBe(searchbox());
    fireEvent.keyDown(code, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves the Enter and Escape that end an IME composition to the IME', () => {
    const { onClose, onAdd } = renderPalette();
    search('こーど');
    fireEvent.keyDown(searchbox(), { key: 'Enter', isComposing: true });
    fireEvent.keyDown(searchbox(), { key: 'Escape', keyCode: 229 });
    expect(onAdd).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(searchbox()).toHaveProperty('value', 'こーど');
  });

  it('keeps the keys it handles away from the board shortcuts', () => {
    const boardKeys = vi.fn();
    window.addEventListener('keydown', boardKeys);
    try {
      renderPalette();
      search('code');
      fireEvent.keyDown(tile('Basics', 'Code'), { key: 'f' });
      fireEvent.keyDown(tile('Basics', 'Code'), { key: 'ArrowRight' });
      fireEvent.keyDown(document.body, { key: '/' });
      expect(boardKeys).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', boardKeys);
    }
  });

  it('searches only what this viewer may add', async () => {
    const { IDEA_CATALOG } = await import('./ideaNodeCatalog');
    renderPalette({ items: IDEA_CATALOG.filter((item) => item.category !== 'interview') });
    search('red flag');
    expect(screen.queryByRole('group', { name: 'Interview' })).toBeNull();
  });
});
