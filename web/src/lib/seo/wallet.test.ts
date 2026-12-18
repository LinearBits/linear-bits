import { describe, expect, it } from 'vitest';
import { HOME_FAQ } from './faq';
import { SEO_ROUTES, seoRoute } from './routes';
import { LEARNING_ACCESS_CLAIM } from './site';

describe('published learning access policy', () => {
  it('describes free learning and paid hosted execution on pricing and memory routes', () => {
    const pricing = seoRoute('pricing');
    const memory = seoRoute('learn-memory');
    expect(pricing.summary).toContain(LEARNING_ACCESS_CLAIM);
    expect(pricing.description).toContain('free problems');
    expect(pricing.description).toContain('Pro adds hosted code execution');
    expect(memory.description).toContain('BigO City');
    expect(memory.summary).toContain('Grammar');
  });

  it('does not advertise retired learning token charges', () => {
    const prose = [
      ...SEO_ROUTES.map((route) => `${route.description} ${route.summary}`),
      ...HOME_FAQ.map((entry) => entry.answer),
    ].join(' ');
    expect(prose).not.toMatch(/\b\d+\s+(?:learn\s+)?tokens?\b/i);
    expect(prose).not.toMatch(/(?:a|one) token opens/i);
    expect(prose).not.toMatch(
      /Pro\s+(?:adds|opens|unlocks|includes)\s+(?:the\s+)?(?:dojo|room|printable|solution)/i,
    );
  });
});
