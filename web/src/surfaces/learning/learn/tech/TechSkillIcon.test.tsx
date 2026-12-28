/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { TECH_SKILL_CATEGORIES, TECH_SKILLS } from '@/content/techSkills.data';
import { TECH_SKILL_MARKS } from '@linearbits/encyclopedia/marks';
import { TECH_LUCIDE_ICONS, TechSkillIcon } from './TechSkillIcon';

describe('TECH_SKILL_MARKS', () => {
  it('covers every encyclopedia skill id', () => {
    const missing = TECH_SKILLS.map((s) => s.id).filter((id) => !TECH_SKILL_MARKS[id]);
    expect(missing).toEqual([]);
  });

  it('uses unique brand colors for sibling lookalikes (cloud + languages)', () => {
    expect(TECH_SKILL_MARKS.aws?.color).not.toBe(TECH_SKILL_MARKS.gcp?.color);
    expect(TECH_SKILL_MARKS.gcp?.color).not.toBe(TECH_SKILL_MARKS.azure?.color);
    expect(TECH_SKILL_MARKS.typescript?.color).not.toBe(TECH_SKILL_MARKS.javascript?.color);
    expect(TECH_SKILL_MARKS.python?.color).not.toBe(TECH_SKILL_MARKS.go?.color);
  });
});

describe('TECH_LUCIDE_ICONS', () => {
  // The map exists so the route does not pull one chunk per icon in lucide-react
  // (241 of its 248 deferred files before this). That only holds while the map
  // is explicit, so a catalog entry naming an icon it lacks must fail here
  // rather than quietly rendering the Layers fallback in production.
  it('covers every icon the checked-in catalog names', () => {
    const named = [
      ...TECH_SKILLS.map((skill) => skill.icon),
      ...TECH_SKILL_CATEGORIES.map((category) => category.icon),
    ].filter((name): name is string => !!name);
    const missing = [...new Set(named)].filter((name) => !TECH_LUCIDE_ICONS[name]).sort();
    expect(missing).toEqual([]);
  });

  it('stays narrow — a namespace import would silently pass the check above', () => {
    expect(Object.keys(TECH_LUCIDE_ICONS).length).toBeLessThan(80);
  });
});

describe('TechSkillIcon', () => {
  it('renders a brand SVG for known skills', () => {
    const { container } = render(<TechSkillIcon skillId="react" size="md" />);
    expect(container.querySelector('svg')).toBeTruthy();
    expect(container.querySelector('.tech-skill-icon')).toBeTruthy();
  });

  it('falls back to Lucide when the skill has no brand mark', () => {
    const { container } = render(<TechSkillIcon skillId="__missing__" lucideName="FileCode" />);
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('sanitizes mark markup before injecting it', () => {
    const marks = TECH_SKILL_MARKS as Record<string, { color: string; paths: string }>;
    marks.__xss__ = {
      color: '#123456',
      paths:
        '<path d="M0 0"/><script>steal()</script><circle r="2" onload="steal()"/>' +
        '<use href="https://evil.test/x.svg#a"/>',
    };
    try {
      const { container } = render(<TechSkillIcon skillId="__xss__" />);
      const html = container.innerHTML.toLowerCase();
      expect(html).toContain('<path');
      expect(html).not.toContain('<script');
      expect(html).not.toContain('onload');
      expect(html).not.toContain('evil.test');
    } finally {
      delete marks.__xss__;
    }
  });

  it('paints a multi-color mark on its brand color instead of the default black', () => {
    const { container } = render(<TechSkillIcon skillId="typescript" />);
    expect(container.querySelector('svg')?.getAttribute('fill')).toBe(
      TECH_SKILL_MARKS.typescript?.color,
    );
  });
});
