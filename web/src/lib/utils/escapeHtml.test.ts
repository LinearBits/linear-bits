import { describe, expect, it } from 'vitest';
import { escapeHtml, escapeHtmlAttribute } from './escapeHtml';

describe('escapeHtml', () => {
  it('escapes &, <, and >', () => {
    expect(escapeHtml('a < b && c > d')).toBe('a &lt; b &amp;&amp; c &gt; d');
  });

  it('escapes & before angle brackets so entity-like input stays literal', () => {
    expect(escapeHtml('&lt;script&gt;')).toBe('&amp;lt;script&amp;gt;');
  });

  it('leaves quotes untouched in element text', () => {
    expect(escapeHtml(`"hi" 'there'`)).toBe(`"hi" 'there'`);
  });

  it('handles empty strings', () => {
    expect(escapeHtml('')).toBe('');
  });
});

describe('escapeHtmlAttribute', () => {
  it('escapes &, <, >, ", and single quotes', () => {
    expect(escapeHtmlAttribute(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;');
  });

  it('escapes & before other entities', () => {
    expect(escapeHtmlAttribute('&quot;')).toBe('&amp;quot;');
  });
});
