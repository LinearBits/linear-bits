/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { LABS, LAB_PREVIEWS } from '@/surfaces/learning/learn/map/labsCourse';
import {
  DATA_STRUCTURE_MEMORY_HUB_SPECS,
  type DataStructureMemoryHubCourseId,
} from '@/content/dataStructureMemoryHubSpecs';
import { DS_IDS } from '@/content/taxonomy.data';
import { ExperimentProjectSidebar } from './ExperimentProjectSidebar';

describe('ExperimentProjectSidebar', () => {
  it('derives every project link from LABS and marks the active project', () => {
    render(<ExperimentProjectSidebar activeId="memorize-array" onNavigate={vi.fn()} />);

    const nav = screen.getByRole('navigation', { name: 'Experiment projects' });
    expect(within(nav).getAllByRole('button')).toHaveLength(LABS.length + 1);
    expect(
      within(nav).getByRole('button', { name: 'Memorize Array' }).getAttribute('aria-current'),
    ).toBe('page');
  });

  it('navigates, collapses, and exposes a focus-trapped mobile drawer', () => {
    const onNavigate = vi.fn();
    const onCollapsedChange = vi.fn();
    render(
      <ExperimentProjectSidebar
        activeId="hub"
        onNavigate={onNavigate}
        onCollapsedChange={onCollapsedChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Algorithm Motion' }));
    expect(onNavigate).toHaveBeenCalledWith('algorithms');

    fireEvent.click(screen.getByRole('button', { name: 'Collapse experiment projects' }));
    expect(onCollapsedChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole('button', { name: 'Expand experiment projects' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Open experiment projects' }));
    const dialog = screen.getByRole('dialog', { name: 'Experiment projects' });
    expect(dialog).toBeTruthy();
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Close experiment projects' }),
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Experiment projects' })).toBeNull();
  });

  it('closes the collapsed rail flyout when a project is chosen', () => {
    const onNavigate = vi.fn();
    render(<ExperimentProjectSidebar activeId="hub" collapsed onNavigate={onNavigate} />);

    const rail = screen.getByRole('complementary', { name: 'Experiment project navigation' });
    const shell = rail.parentElement;
    fireEvent.mouseEnter(rail);
    expect(shell?.getAttribute('data-flyout')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Algorithm Motion' }));
    expect(onNavigate).toHaveBeenCalledWith('algorithms');
    expect(shell?.getAttribute('data-flyout')).toBeNull();
  });

  it('registers complete Memorize Array hub metadata and preview', () => {
    const lab = LABS.find(({ id }) => id === 'memorize-array');
    const preview = LAB_PREVIEWS['memorize-array'];

    expect(lab).toMatchObject({
      title: 'Memorize Array',
      icon: 'Grid',
      meta: '8 recall canvases · 29 problems',
    });
    if (!preview) throw new Error('Missing Memorize Array preview');
    expect(preview.nodes).toHaveLength(3);
    expect(preview.edges).toEqual([
      ['recognize', 'connect'],
      ['connect', 'rebuild'],
    ]);
  });

  it('registers Memory Hub as the memory-canvas family index', () => {
    const lab = LABS.find(({ id }) => id === 'memory-hub');
    const preview = LAB_PREVIEWS['memory-hub'];

    expect(lab).toMatchObject({
      title: 'Memory Hub',
      icon: 'Library',
    });
    expect(lab?.meta).toContain('memory canvases');
    if (!preview) throw new Error('Missing Memory Hub preview');
    expect(preview.nodes).toHaveLength(3);
    expect(preview.edges).toHaveLength(2);
  });

  it('registers the Memorize DP canvas metadata and preview', () => {
    const lab = LABS.find(({ id }) => id === 'memorize-dp');
    const preview = LAB_PREVIEWS['memorize-dp'];

    expect(lab).toMatchObject({
      title: 'Memorize DP',
      icon: 'Database',
      meta: '7 memory districts · 16 patterns',
    });
    if (!preview) throw new Error('Missing Memorize DP preview');
    expect(preview.nodes).toHaveLength(3);
    expect(preview.edges).toEqual([
      ['state', 'transition'],
      ['transition', 'table'],
    ]);
  });

  it('registers the DP Mind Map as a separate compact canvas', () => {
    const lab = LABS.find(({ id }) => id === 'dp-mind-map');
    const preview = LAB_PREVIEWS['dp-mind-map'];

    expect(lab).toMatchObject({
      title: 'DP Mind Map',
      icon: 'Workflow',
      meta: '7 routes · 16 Learn · 23 beyond',
    });
    if (!preview) throw new Error('Missing DP Mind Map preview');
    expect(preview.nodes.map(({ id }) => id)).toEqual(['shape', 'recipe', 'horizon']);
    expect(preview.edges).toEqual([
      ['shape', 'recipe'],
      ['recipe', 'horizon'],
    ]);
  });

  it('no longer lists mind maps as a lab — they moved to /learn/mind-maps', () => {
    expect(LABS.map(({ id }) => String(id))).not.toContain('mind-map-atlas');
    expect(Object.keys(LAB_PREVIEWS)).not.toContain('mind-map-atlas');
  });

  it('registers Chess Tactics as an original practice canvas', () => {
    const lab = LABS.find(({ id }) => id === 'chess-puzzle');
    const preview = LAB_PREVIEWS['chess-puzzle'];

    expect(lab).toMatchObject({
      title: 'Chess Tactics',
      icon: 'Crown',
      meta: '5 original studies · offline progress',
    });
    if (!preview) throw new Error('Missing Chess Tactics preview');
    expect(preview.nodes).toHaveLength(3);
    expect(preview.edges).toEqual([
      ['scan', 'line'],
      ['line', 'finish'],
    ]);
  });

  it('registers one standalone routed hub for every remaining Data Structures category', () => {
    const registeredCourseIds = new Set<DataStructureMemoryHubCourseId>(
      DATA_STRUCTURE_MEMORY_HUB_SPECS.map(({ courseId }) => courseId),
    );

    expect(
      DS_IDS.every((courseId) => courseId === 'arrays' || registeredCourseIds.has(courseId)),
    ).toBe(true);
    expect(new Set(DATA_STRUCTURE_MEMORY_HUB_SPECS.map(({ id }) => id)).size).toBe(
      DATA_STRUCTURE_MEMORY_HUB_SPECS.length,
    );

    DATA_STRUCTURE_MEMORY_HUB_SPECS.forEach((spec) => {
      const cardCount: number = spec.cardCount;
      expect(LABS.find(({ id }) => id === spec.id)).toMatchObject({
        title: spec.title,
        meta: `${spec.families.length} memory ${
          spec.families.length === 1 ? 'district' : 'districts'
        } · ${cardCount} ${cardCount === 1 ? 'card' : 'cards'}`,
      });
      const preview = LAB_PREVIEWS[spec.id];
      expect(preview.nodes).toHaveLength(3);
      expect(preview.nodes.find(({ id }) => id === 'cue')?.meta).toBe(
        `${cardCount} ${cardCount === 1 ? 'pattern' : 'patterns'}`,
      );
      expect(preview.nodes.find(({ id }) => id === 'rule')?.meta).toBe(
        `${spec.families.length} ${spec.families.length === 1 ? 'district' : 'districts'}`,
      );
      expect(LAB_PREVIEWS[spec.id].edges).toEqual([
        ['cue', 'rule'],
        ['rule', 'moves'],
      ]);
    });
  });
});
