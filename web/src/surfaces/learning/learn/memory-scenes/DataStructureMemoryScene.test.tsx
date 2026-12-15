/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DATA_STRUCTURE_MEMORY_HUB_SPECS } from '@/content/dataStructureMemoryHubSpecs';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { problemMemoryCardFor } from '@/content/problemMemoryCards';
import { buildDataStructureMemoryHub } from './buildDataStructureMemoryHub';
import { DataStructureMemoryScene } from './DataStructureMemoryScene';
import {
  DATA_STRUCTURE_MEMORY_VISUAL_REGISTRY,
  resolveDataStructureMemorySceneModel,
} from './dataStructureMemoryVisualRegistry';

const familyManifest = DATA_STRUCTURE_MEMORY_HUB_SPECS.flatMap((spec) =>
  spec.families.map((family) => ({ spec, family })),
);

describe('data-structure memory visual registry', () => {
  it('registers every family once with a unique, course-correct visual variant', () => {
    const expectedFamilyIds = familyManifest.map(({ family }) => family.id).sort();
    const registeredFamilyIds = Object.keys(DATA_STRUCTURE_MEMORY_VISUAL_REGISTRY).sort();
    const variants = Object.values(DATA_STRUCTURE_MEMORY_VISUAL_REGISTRY).map(
      ({ variant }) => variant,
    );

    expect(expectedFamilyIds).toHaveLength(53);
    expect(registeredFamilyIds).toEqual(expectedFamilyIds);
    expect(new Set(variants).size).toBe(53);

    for (const { spec, family } of familyManifest) {
      expect(DATA_STRUCTURE_MEMORY_VISUAL_REGISTRY[family.id].kind).toBe(spec.courseId);
    }
  });

  it('resolves all 219 catalog cards to card-specific tokens, focus, cue, and signatures', () => {
    const cards = DATA_STRUCTURE_MEMORY_HUB_SPECS.flatMap(
      (spec) => buildDataStructureMemoryHub(spec, authoringCatalog, problemMemoryCardFor).cards,
    );
    const models = cards.map((card) => resolveDataStructureMemorySceneModel(card));

    expect(cards).toHaveLength(219);
    expect(models).toHaveLength(219);
    expect(new Set(models.map(({ cardSignature }) => cardSignature)).size).toBe(219);
    expect(
      new Set(models.map(({ familyId, tokens }) => `${familyId}:${tokens.join(':')}`)).size,
    ).toBe(219);
    expect(
      new Set(
        models.map(
          ({ familyId, focus }) =>
            `${familyId}:${focus.x}:${focus.y}:${focus.rx}:${focus.ry}:${focus.rotate}`,
        ),
      ).size,
    ).toBe(219);

    for (const [index, model] of models.entries()) {
      const card = cards[index];
      expect(model.cardId).toBe(card?.id);
      expect(model.kind).toBe(card?.courseId);
      expect(model.familyId).toBe(card?.familyId);
      expect(model.tokens).toHaveLength(3);
      expect(model.tokens.every(Boolean)).toBe(true);
      expect(model.cue).toBe(card?.recognitionCue.trim());
      expect(model.description).toContain(card?.recognitionCue.trim());
    }
  });

  it('renders every family variant with its accessible cue, identity rail, and guided ring', () => {
    const scenes = familyManifest.map(({ spec, family }) => {
      const title = `${spec.shortTitle}: ${family.title}`;
      const cue = `Recall ${family.anchor}`;
      const model = resolveDataStructureMemorySceneModel({
        id: `visual-${family.id}`,
        courseId: spec.courseId,
        familyId: family.id,
        title,
        recognitionCue: cue,
        visualToken: family.id,
        visualLabel: family.anchor,
      });
      return { family, model, title, cue };
    });

    const view = render(
      <>
        {scenes.map(({ family, model, title }) => (
          <DataStructureMemoryScene
            key={family.id}
            kind={model.kind}
            title={title}
            model={model}
            guided
          />
        ))}
      </>,
    );

    expect(screen.getAllByRole('img')).toHaveLength(53);
    expect(view.container.querySelectorAll('[data-data-structure-memory-variant]')).toHaveLength(
      53,
    );
    expect(view.container.querySelectorAll('[data-guided-memory-focus]')).toHaveLength(53);
    expect(view.container.querySelectorAll('[data-scene-card-signature]')).toHaveLength(53);
    expect(view.container.querySelectorAll('[data-visual-language="dp-technical"]')).toHaveLength(
      53,
    );
    expect(view.container.querySelectorAll('.ds-memory-scene__guide-ring')).toHaveLength(53);
    expect(view.container.querySelectorAll('.ds-memory-scene__token-text')).toHaveLength(159);
    expect(
      new Set(
        [...view.container.querySelectorAll('[data-data-structure-memory-variant]')].map((scene) =>
          scene.getAttribute('data-data-structure-memory-variant'),
        ),
      ).size,
    ).toBe(53);

    for (const { family, cue } of scenes) {
      const svg = view.container.querySelector(
        `[data-data-structure-memory-family="${family.id}"]`,
      );
      expect(svg?.querySelector('desc')?.textContent).toContain(cue);
    }
  });

  it('keeps the heap tree and array representations byte-for-byte consistent', () => {
    const heapSpec = DATA_STRUCTURE_MEMORY_HUB_SPECS.find(({ courseId }) => courseId === 'heaps');
    const heapCard = heapSpec
      ? buildDataStructureMemoryHub(heapSpec, authoringCatalog, problemMemoryCardFor).cards[0]
      : undefined;
    expect(heapCard).toBeTruthy();
    if (!heapCard) return;

    const model = resolveDataStructureMemorySceneModel(heapCard);
    const view = render(
      <DataStructureMemoryScene kind="heaps" title={heapCard.title} model={model} />,
    );
    const treeValues = [...view.container.querySelectorAll('[data-heap-tree-node]')].map((node) =>
      node.getAttribute('data-heap-tree-node'),
    );
    const arrayValues = [...view.container.querySelectorAll('[data-heap-array-cell]')].map((node) =>
      node.getAttribute('data-heap-array-cell'),
    );

    expect(treeValues).toHaveLength(7);
    expect(arrayValues).toHaveLength(7);
    expect(arrayValues).toEqual(treeValues);
  });

  it('renders the mirror hall character rail as a true palindrome', () => {
    const stringsSpec = DATA_STRUCTURE_MEMORY_HUB_SPECS.find(
      ({ courseId }) => courseId === 'strings',
    );
    const mirrorCard = stringsSpec
      ? buildDataStructureMemoryHub(stringsSpec, authoringCatalog, problemMemoryCardFor).cards.find(
          ({ familyId }) => familyId === 'string-mirror-hall',
        )
      : undefined;
    expect(mirrorCard).toBeTruthy();
    if (!mirrorCard) return;

    const model = resolveDataStructureMemorySceneModel(mirrorCard);
    const view = render(
      <DataStructureMemoryScene kind="strings" title={mirrorCard.title} model={model} />,
    );
    const rail = view.container
      .querySelector('[data-scene-variant="mirror-hall"]')
      ?.getAttribute('data-string-rail');

    expect(rail).toHaveLength(7);
    expect(rail).toBe(
      Array.from(rail ?? '')
        .reverse()
        .join(''),
    );
  });
});
