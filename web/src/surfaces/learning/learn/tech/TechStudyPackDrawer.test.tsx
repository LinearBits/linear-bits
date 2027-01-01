/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TECH_SKILLS } from '@/content/techSkills.data';
import { ToastProvider } from '@/shell/ToastProvider';
import { TechStudyPackDrawer } from './TechStudyPackDrawer';
import type { TechPrepController } from './useTechPrepController';

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ navigateToAppUrl: vi.fn() }),
}));

afterEach(cleanup);

describe('TechStudyPackDrawer', () => {
  it('renders the cart list on the left and an embedded print preview on the right', () => {
    const skill = TECH_SKILLS[0]!;
    const skillById = new Map([[skill.id, skill]]);
    const controller = {
      studyPackItems: [
        { id: `skill:${skill.id}`, skillId: skill.id, kind: 'skill', label: skill.name },
      ],
      printPackLocked: false,
      removeStudyPackItem: vi.fn(),
      clearStudyPack: vi.fn(),
    } as unknown as TechPrepController;

    render(
      <ToastProvider>
        <TechStudyPackDrawer
          open
          onClose={vi.fn()}
          skillById={skillById}
          controller={controller}
          onCopy={vi.fn(async () => true)}
          onSelectSkill={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(screen.getByRole('button', { name: skill.name })).toBeTruthy();
    const preview = screen.getByRole('region', { name: 'Print preview' });
    const iframe = preview.querySelector('iframe');
    expect(iframe).toBeTruthy();
    expect(iframe?.getAttribute('srcdoc')).toContain(skill.name);
    expect(iframe?.getAttribute('srcdoc')).not.toContain('window.print()');
  });
});
