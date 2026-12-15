import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Glyph } from './gamesUi';

describe('Glyph', () => {
  it('sanitizes injected script tags and event handlers in SVG markup', () => {
    const html = renderToStaticMarkup(
      <Glyph
        markup={
          '<path d="M4 4 L20 20"/><script>alert(1)</script><circle cx="8" cy="8" r="3" onload="steal()"/>'
        }
      />,
    );
    expect(html).toContain('<path d="M4 4 L20 20"');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onload');
  });
});
