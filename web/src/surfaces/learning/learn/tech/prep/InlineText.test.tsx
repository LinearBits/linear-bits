import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { InlineText } from './InlineText';

describe('InlineText', () => {
  it('reads code before bold, and code inside bold', () => {
    const html = renderToStaticMarkup(
      <InlineText text="**Compare `iss` first**, pass `**kwargs` and `a < b`, 2 ** 3" />,
    ).replaceAll(' class="topic-inline-code"', '');
    expect(html).toBe(
      '<strong>Compare <code>iss</code> first</strong>, pass <code>**kwargs</code> and ' +
        '<code>a &lt; b</code>, 2 ** 3',
    );
  });
});
