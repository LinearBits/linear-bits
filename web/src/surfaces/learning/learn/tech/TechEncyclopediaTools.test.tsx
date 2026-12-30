/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { resetLiveCatalogForTests, setLiveCatalog } from '@/content/catalogStore';
import { TECH_SKILLS } from '@/content/techSkills.data';
import { buildCatalogWithPacks } from '@/plugins/authoringCatalog.testSupport';
import { TechHubModeBar } from './TechHubModeBar';
import {
  TechHubToolPanel,
  TechSkillCourseBridges,
  TechSkillCourseLessons,
  TechSkillIncidentsSection,
  TechSkillScaleStrip,
} from './TechEncyclopediaTools';

const catalogProviderProps = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock('@/shell/prefetchRoomChunks', () => ({
  prefetchCatalogProvider: async () => ({
    CatalogProvider: (props: Record<string, unknown>) => {
      catalogProviderProps.push(props);
      return null;
    },
  }),
}));

afterEach(() => {
  resetLiveCatalogForTests();
  catalogProviderProps.length = 0;
});

describe('TechEncyclopediaTools (v1.2.0 160-entry upgrade)', () => {
  it('loads 160 authored skills with scale profiles, incident playbooks, and course bridges', () => {
    expect(TECH_SKILLS.length).toBeGreaterThanOrEqual(160);
    const goSkill = TECH_SKILLS.find((s) => s.id === 'go');
    expect(goSkill).toBeTruthy();
    expect(goSkill?.scaleProfile?.latencyTier).toBeTruthy();
    expect(goSkill?.incidentPlaybooks?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(goSkill?.courseLinks?.length ?? 0).toBeGreaterThanOrEqual(1);

    render(
      <div>
        <TechSkillScaleStrip skill={goSkill!} />
        <TechSkillIncidentsSection skill={goSkill!} />
        <TechSkillCourseBridges skill={goSkill!} />
      </div>,
    );
    expect(screen.getByLabelText('Operational envelope')).toBeTruthy();
    expect(screen.getByText('Production incident playbooks')).toBeTruthy();
    expect(screen.getByText(goSkill!.incidentPlaybooks![0]!.rootCause)).toBeTruthy();
    expect(
      screen.getAllByText('The root cause and mitigation for this incident are part of Pro.'),
    ).toHaveLength(goSkill!.incidentPlaybooks!.length - 1);
    expect(screen.getByText('Hands-on LinearBits courses')).toBeTruthy();
  });

  it('lists the course lessons an entry links to, titled by the installed catalog', async () => {
    setLiveCatalog(buildCatalogWithPacks(), 'api');
    const onNavigate = vi.fn();
    render(<TechSkillCourseLessons skillId="python" onNavigate={onNavigate} />);

    expect(await screen.findByText('Learn it in a course')).toBeTruthy();
    const lesson = screen.getByRole('link', { name: /Append, alias, and copy lists deliberately/ });
    expect(lesson.getAttribute('href')).toBe('/learn/studio?item=python-micro-list-append-copy');
    expect(lesson.textContent).toContain('Python (Micro)');
    expect(screen.getAllByRole('link')).toHaveLength(12);
    fireEvent.click(lesson);
    expect(onNavigate).toHaveBeenCalledWith('/learn/studio?item=python-micro-list-append-copy');
  });

  it('omits the lesson section for an entry without lessons in the catalog', async () => {
    const { container: unlinked } = render(<TechSkillCourseLessons skillId="typescript" />);
    const { container: notLoaded } = render(<TechSkillCourseLessons skillId="python" />);
    await act(async () => {
      await import('@/content/encyclopediaLessonLinks');
    });
    expect(unlinked.innerHTML).toBe('');
    expect(notLoaded.innerHTML).toBe('');
  });

  it('loads the live catalog for linked lessons as a headless provider', async () => {
    const { container } = render(<TechSkillCourseLessons skillId="python" />);
    await waitFor(() => expect(catalogProviderProps.length).toBeGreaterThan(0));
    expect(catalogProviderProps.every((props) => props.headless === true)).toBe(true);
    expect(container.innerHTML).toBe('');
  });

  it('copies matching comparison rows and swaps custom technologies', () => {
    const onCopyText = vi.fn();
    render(
      <TechHubToolPanel
        mode="compare"
        skills={TECH_SKILLS}
        onSelectSkill={vi.fn()}
        onCopyText={onCopyText}
        copied={false}
      />,
    );
    const rows = screen.getAllByRole('row');
    const dimension = rows[1]!.firstElementChild!.textContent!;
    const search = screen.getByRole('searchbox', { name: 'Filter comparison dimensions' });
    fireEvent.change(search, { target: { value: dimension } });
    expect(screen.getAllByRole('row').length).toBeLessThan(rows.length);
    fireEvent.click(screen.getByRole('button', { name: 'Copy comparison' }));
    expect(onCopyText).toHaveBeenCalledWith(expect.stringContaining(dimension));
    fireEvent.click(screen.getByRole('button', { name: 'Compare custom pair' }));
    const first = screen.getByLabelText('First technology') as HTMLSelectElement;
    const second = screen.getByLabelText('Second technology') as HTMLSelectElement;
    const original = first.value;
    fireEvent.click(screen.getByRole('button', { name: 'Swap technologies' }));
    expect(second.value).toBe(original);
    fireEvent.change(first, { target: { value: second.value } });
    expect(first.value).toBe(original);
    expect(second.value).not.toBe(original);
  });

  it('filters remaining stack checks and resets only the selected stack', () => {
    render(
      <TechHubToolPanel
        mode="stacks"
        skills={TECH_SKILLS}
        onSelectSkill={vi.fn()}
        onCopyText={vi.fn()}
        copied={false}
      />,
    );
    const selector = screen.getByLabelText('Architecture blueprint') as HTMLSelectElement;
    const firstStack = selector.value;
    const first = screen.getAllByRole('checkbox')[0]!;
    fireEvent.click(first);
    fireEvent.click(screen.getByRole('button', { name: 'Remaining only' }));
    expect(first.isConnected).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Remaining only' }));
    fireEvent.change(selector, { target: { value: selector.options[1]!.value } });
    expect(screen.queryByRole('checkbox', { checked: true })).toBeNull();
    fireEvent.click(screen.getAllByRole('checkbox')[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Reset this stack' }));
    expect(screen.queryByRole('checkbox', { checked: true })).toBeNull();
    fireEvent.change(selector, { target: { value: firstStack } });
    expect(screen.getByRole('checkbox', { checked: true })).toBeTruthy();
  });

  it('renders head-to-head comparator, reference stacks, roadmaps, and ADR builder', () => {
    const onSelectSkill = vi.fn();
    const onCopyText = vi.fn();
    const onModeChange = vi.fn();

    const { rerender } = render(
      <div>
        <TechHubModeBar mode="compare" dueCount={0} onModeChange={onModeChange} />
        <TechHubToolPanel
          mode="compare"
          skills={TECH_SKILLS.slice(0, 20)}
          onSelectSkill={onSelectSkill}
          onCopyText={onCopyText}
          copied={false}
        />
      </div>,
    );
    expect(screen.getByText('Head-to-Head Architecture Comparator')).toBeTruthy();

    rerender(
      <TechHubToolPanel
        mode="stacks"
        skills={TECH_SKILLS}
        onSelectSkill={onSelectSkill}
        onCopyText={onCopyText}
        copied={false}
      />,
    );
    expect(screen.getByText('Reference Production Architecture Stacks')).toBeTruthy();

    rerender(
      <TechHubToolPanel
        mode="roadmaps"
        skills={TECH_SKILLS}
        onSelectSkill={onSelectSkill}
        onCopyText={onCopyText}
        copied={false}
      />,
    );
    expect(screen.getByText('Role-Based Engineering Roadmaps')).toBeTruthy();

    rerender(
      <TechHubToolPanel
        mode="adr"
        skills={TECH_SKILLS.slice(0, 10)}
        onSelectSkill={onSelectSkill}
        onCopyText={onCopyText}
        copied={false}
      />,
    );
    expect(screen.getByText('Architecture Decision Record (ADR) Builder')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Copy Markdown/i }));
    expect(onCopyText).toHaveBeenCalledTimes(1);
  });
});
