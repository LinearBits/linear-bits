// @vitest-environment happy-dom

import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { PLAN_TEMPLATES } from './data/planTemplates';
import { hasPlanArt, PlanArt } from './planArt';

describe('plan art', () => {
  it('gives the free practice plan a scene of its own, not the hashed generic', () => {
    expect(hasPlanArt('free-practice')).toBe(true);

    const { container } = render(<PlanArt artId="free-practice" animated={false} />);
    const free = container.innerHTML;
    // Same viewBox, different drawing: a generic bucket would render identically
    // to some other unknown id.
    const generic = render(<PlanArt artId="some-user-plan" animated={false} />).container.innerHTML;
    expect(free).not.toBe(generic);
  });

  it('draws every seeded template, so no starter plan falls back to a generic', () => {
    for (const template of PLAN_TEMPLATES) {
      expect(hasPlanArt(template.id), template.id).toBe(true);
    }
  });

  it('covers the panel by default and contains when asked', () => {
    const cover = render(
      <PlanArt artId="session-sprint" animated={false} />,
    ).container.querySelector('svg');
    expect(cover?.getAttribute('preserveAspectRatio')).toBe('xMidYMid slice');

    const contain = render(
      <PlanArt artId="session-sprint" animated={false} fit="contain" />,
    ).container.querySelector('svg');
    expect(contain?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
  });
});
