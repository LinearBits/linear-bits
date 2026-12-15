/**
 * @vitest-environment happy-dom
 */
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { TechSkillDef } from '@/content/techSkills.data';
import { TechSkillTree, type TechTreeGroup } from './TechSkillTree';

const COLLAPSE_KEY = 'learn:tech-tree:collapsed';

function entry(id: string, name: string): TechSkillDef {
  return { id, name, kind: 'tool', categoryIds: [], summary: `${name} summary` };
}

const groups: TechTreeGroup[] = [
  { category: { id: 'build', title: 'Build', icon: '' }, items: [entry('vite', 'Vite')] },
  { category: { id: 'data', title: 'Data', icon: '' }, items: [entry('postgres', 'Postgres')] },
];

function Harness() {
  const searchRef = useRef<HTMLInputElement>(null);
  return (
    <TechSkillTree
      groups={groups}
      skillCount={2}
      categoryCount={2}
      query=""
      onQueryChange={vi.fn()}
      kindFilter="all"
      onKindFilterChange={vi.fn()}
      selectedId=""
      onSelect={vi.fn()}
      onResetFilters={vi.fn()}
      searchRef={searchRef}
    />
  );
}

function persisted(): string[] {
  return JSON.parse(localStorage.getItem(COLLAPSE_KEY) ?? '[]') as string[];
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('TechSkillTree collapse persistence', () => {
  it('falls back to fully expanded when the persisted state is malformed', () => {
    localStorage.setItem(COLLAPSE_KEY, '{not json');
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Build' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: 'Vite, tool' })).toBeTruthy();
  });

  it('round-trips collapse-all and expand-all through storage', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all categories' }));
    expect(persisted().sort()).toEqual(['build', 'data']);
    expect(screen.queryByRole('button', { name: 'Vite, tool' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Build' }).getAttribute('aria-expanded')).toBe(
      'false',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Expand all categories' }));
    expect(persisted()).toEqual([]);
    expect(screen.getByRole('button', { name: 'Vite, tool' })).toBeTruthy();
  });
});

describe('TechSkillTree keyboard navigation', () => {
  it('walks into an open branch with ArrowRight and jumps to the ends with Home/End', () => {
    render(<Harness />);
    const build = screen.getByRole('button', { name: 'Build' });
    const postgres = screen.getByRole('button', { name: 'Postgres, tool' });

    build.focus();
    fireEvent.keyDown(build, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Vite, tool' }));

    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(document.activeElement).toBe(postgres);

    fireEvent.keyDown(postgres, { key: 'Home' });
    expect(document.activeElement).toBe(build);
  });

  it('steps over a collapsed branch instead of aiming at its hidden leaves', () => {
    render(<Harness />);
    const build = screen.getByRole('button', { name: 'Build' });
    fireEvent.click(build);
    expect(build.getAttribute('aria-expanded')).toBe('false');

    build.focus();
    fireEvent.keyDown(build, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Data' }));

    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(build);
  });

  it('leaves Home and End to the caret in the search box', () => {
    render(<Harness />);
    const search = screen.getByRole('textbox', { name: 'Search skills, tools, concepts' });
    search.focus();
    fireEvent.keyDown(search, { key: 'End' });
    expect(document.activeElement).toBe(search);
  });
});
