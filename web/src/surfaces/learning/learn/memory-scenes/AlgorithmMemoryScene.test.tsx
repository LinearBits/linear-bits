/**
 * @vitest-environment happy-dom
 */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Item } from '@/content';
import { MEMORY_HUB_ALGORITHM_IDS } from './memoryHubTypes';
import {
  ALGORITHM_MEMORY_SCENE_META,
  ALGORITHM_MEMORY_SCRATCH_TARGETS,
  AlgorithmMemoryScene,
} from './AlgorithmMemoryScene';

function itemFor(familyId: (typeof MEMORY_HUB_ALGORITHM_IDS)[number]): Item {
  return {
    id: `${familyId}-problem`,
    kind: 'problem',
    title: `${familyId} memory problem`,
    tags: [familyId],
    status: 'todo',
    prereqs: [],
    courseId: familyId,
    topicId: `${familyId}-core`,
    curriculumRole: 'core',
    requiredForCompletion: true,
    skillIds: [familyId],
    learningObjectives: [`Recall ${familyId}`],
    contentVersion: '1',
  };
}

describe('AlgorithmMemoryScene', () => {
  it('renders one distinct accessible black-and-white doodle for every remaining family', () => {
    expect(MEMORY_HUB_ALGORITHM_IDS).toHaveLength(10);
    expect(new Set(Object.values(ALGORITHM_MEMORY_SCENE_META).map(({ key }) => key)).size).toBe(10);

    const { container } = render(
      <>
        {MEMORY_HUB_ALGORITHM_IDS.map((familyId) => (
          <AlgorithmMemoryScene
            key={familyId}
            item={itemFor(familyId)}
            familyId={familyId}
            revealed={false}
          />
        ))}
      </>,
    );

    for (const familyId of MEMORY_HUB_ALGORITHM_IDS) {
      const scene = container.querySelector<SVGSVGElement>(
        `[data-algorithm-memory-scene="${familyId}"]`,
      );
      expect(scene).toBeTruthy();
      expect(scene?.getAttribute('role')).toBe('img');
      expect(scene?.getAttribute('height')).toBeNull();
      expect(scene?.style.height).toBe('auto');
      expect(scene?.dataset.sceneKey).toBe(ALGORITHM_MEMORY_SCENE_META[familyId].key);
      expect(scene?.dataset.memoryPhase).toBe('spot');
      expect(scene?.querySelector(`[data-scene-content="${familyId}"]`)).toBeTruthy();

      const labelledBy = scene?.getAttribute('aria-labelledby')?.split(' ') ?? [];
      expect(labelledBy).toHaveLength(2);
      expect(container.querySelector(`#${labelledBy[0]}`)?.textContent).toContain(
        `${familyId} memory problem`,
      );
      expect(container.querySelector(`#${labelledBy[1]}`)?.textContent).toBe(
        ALGORITHM_MEMORY_SCENE_META[familyId].cue,
      );
      expect(scene?.querySelector('[tabindex]')).toBeNull();
    }
  });

  it.each(MEMORY_HUB_ALGORITHM_IDS)(
    'visibly changes the %s scene when the memory is revealed',
    (familyId) => {
      const item = itemFor(familyId);
      const { container, rerender } = render(
        <AlgorithmMemoryScene item={item} familyId={familyId} revealed={false} />,
      );
      const cueMarkup = container.querySelector('svg')?.innerHTML;

      rerender(<AlgorithmMemoryScene item={item} familyId={familyId} revealed />);

      const scene = container.querySelector<SVGSVGElement>(
        `[data-algorithm-memory-scene="${familyId}"]`,
      );
      expect(scene?.dataset.memoryPhase).toBe('reveal');
      expect(scene?.innerHTML).not.toBe(cueMarkup);
      expect(scene?.querySelector('[data-reveal-only]')).toBeTruthy();
      expect(scene?.querySelector('[data-reveal-badge="reveal"]')).toBeTruthy();

      const descriptionId = scene?.getAttribute('aria-labelledby')?.split(' ')[1];
      expect(container.querySelector(`#${descriptionId}`)?.textContent).toBe(
        ALGORITHM_MEMORY_SCENE_META[familyId].reveal,
      );
    },
  );

  it.each(MEMORY_HUB_ALGORITHM_IDS)(
    'circles the exact %s decision target in guided mode',
    (familyId) => {
      const { container } = render(
        <AlgorithmMemoryScene
          item={itemFor(familyId)}
          familyId={familyId}
          phase="predict"
          guided
          districtLabel="Pattern district"
        />,
      );
      const scene = container.querySelector<SVGSVGElement>(
        `[data-algorithm-memory-scene="${familyId}"]`,
      );
      const scratch = scene?.querySelector('[data-memory-indicator="scratch-circle"]');

      expect(scene?.dataset.memoryPhase).toBe('predict');
      expect(scene?.dataset.guided).toBe('true');
      expect(scene?.dataset.districtLabel).toBe('Pattern district');
      expect(scene?.querySelector('[data-reveal-only]')).toBeNull();
      expect(scratch?.getAttribute('data-scratch-phase')).toBe('predict');
      expect(scratch?.getAttribute('data-scratch-target')).toBe(
        ALGORITHM_MEMORY_SCRATCH_TARGETS[familyId].label,
      );
      expect(scratch?.querySelectorAll('.algorithm-memory-scratch__ring')).toHaveLength(2);
      expect(scene?.querySelector('[data-phase-badge="predict"]')?.textContent).toContain('→');

      const descriptionId = scene?.getAttribute('aria-labelledby')?.split(' ')[1];
      const description = container.querySelector(`#${descriptionId}`)?.textContent;
      expect(description).toContain(
        `Guided focus: ${ALGORITHM_MEMORY_SCRATCH_TARGETS[familyId].label} is circled.`,
      );
      expect(description).toContain('District: Pattern district.');
    },
  );

  it('evolves the scratch cue through spot, predict, and reveal without looping animation markup', () => {
    const item = itemFor('backtracking');
    const { container, rerender } = render(
      <AlgorithmMemoryScene item={item} familyId="backtracking" phase="spot" guided />,
    );

    expect(container.querySelector('[data-scratch-phase="spot"]')?.textContent).toContain('?');
    expect(container.querySelector('[data-phase-badge="spot"]')?.textContent).toContain('?');

    rerender(
      <AlgorithmMemoryScene item={item} familyId="backtracking" revealed phase="predict" guided />,
    );
    expect(container.querySelector('[data-scratch-phase="predict"]')?.textContent).toContain('→');
    expect(container.querySelector('[data-reveal-only]')).toBeNull();

    rerender(<AlgorithmMemoryScene item={item} familyId="backtracking" phase="reveal" guided />);
    expect(container.querySelector('[data-scratch-phase="reveal"]')?.textContent).toContain('✓');
    expect(container.querySelector('[data-reveal-only]')).toBeTruthy();
    expect(container.querySelector('[data-phase-badge="reveal"] path')).toBeTruthy();
    expect(container.querySelector('animate, animateTransform')).toBeNull();
  });

  it('removes duplicate SVG semantics when the scene is decorative', () => {
    const { container } = render(
      <AlgorithmMemoryScene
        item={itemFor('graphs')}
        familyId="graphs"
        phase="spot"
        guided
        decorative
      />,
    );
    const scene = container.querySelector<SVGSVGElement>('[data-algorithm-memory-scene="graphs"]');

    expect(scene?.getAttribute('role')).toBeNull();
    expect(scene?.getAttribute('aria-hidden')).toBe('true');
    expect(scene?.getAttribute('aria-labelledby')).toBeNull();
    expect(scene?.querySelector('title, desc')).toBeNull();
  });
});
