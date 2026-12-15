import { describe, expect, it } from 'vitest';
import { htmlToMarkdown, markdownToHtml, plainFieldText, toPlainText } from './inlineMarkdown';

describe('htmlToMarkdown', () => {
  it('converts bold, italic, code, highlight and links', () => {
    expect(htmlToMarkdown('a <b>bold</b> b')).toBe('a **bold** b');
    expect(htmlToMarkdown('a <strong>bold</strong> b')).toBe('a **bold** b');
    expect(htmlToMarkdown('a <i>em</i> b')).toBe('a _em_ b');
    expect(htmlToMarkdown('a <em>em</em> b')).toBe('a _em_ b');
    expect(htmlToMarkdown('a <code>x = 1</code> b')).toBe('a `x = 1` b');
    expect(htmlToMarkdown('a <mark>hot</mark> b')).toBe('a ==hot== b');
    expect(htmlToMarkdown('see <a href="https://x.dev">docs</a>')).toBe(
      'see [docs](https://x.dev)',
    );
  });

  it('collapses breaks and decodes entities', () => {
    expect(htmlToMarkdown('a<br>b')).toBe('a b');
    expect(htmlToMarkdown('1 &lt; 2 &amp;&amp; 3 &gt; 0')).toBe('1 < 2 && 3 > 0');
    expect(htmlToMarkdown('a&nbsp;&nbsp;b')).toBe('a b');
  });

  it('does not reformat markdown-looking text inside code spans', () => {
    expect(htmlToMarkdown('<code>a_b_c</code>')).toBe('`a_b_c`');
  });

  it('keeps a code span inside a highlight', () => {
    expect(htmlToMarkdown('Use <mark>the <code>dp[i] &lt; 0</code> table</mark> here')).toBe(
      'Use ==the `dp[i] < 0` table== here',
    );
    expect(htmlToMarkdown(markdownToHtml('Use ==the `dp[i]` table== here'))).toBe(
      'Use ==the `dp[i]` table== here',
    );
  });

  it('decodes a literal entity inside code or a highlight only once', () => {
    expect(htmlToMarkdown('Escape <code>&lt;</code> as <code>&amp;lt;</code>')).toBe(
      'Escape `<` as `&lt;`',
    );
    expect(htmlToMarkdown('<mark>a &amp;amp; b</mark>')).toBe('==a &amp; b==');
  });

  it('strips unknown tags but keeps text', () => {
    expect(htmlToMarkdown('<span class="x">hi</span>')).toBe('hi');
  });
});

describe('markdownToHtml', () => {
  it('converts the safe subset to HTML', () => {
    expect(markdownToHtml('a **bold** b')).toBe('a <b>bold</b> b');
    expect(markdownToHtml('a _em_ b')).toBe('a <i>em</i> b');
    expect(markdownToHtml('a `code` b')).toBe('a <code>code</code> b');
    expect(markdownToHtml('a ==hot== b')).toBe('a <mark class="cdx-marker">hot</mark> b');
    expect(markdownToHtml('see [docs](https://x.dev)')).toBe(
      'see <a href="https://x.dev">docs</a>',
    );
  });

  it('escapes HTML and leaves underscores in urls intact', () => {
    expect(markdownToHtml('1 < 2 & 3')).toBe('1 &lt; 2 &amp; 3');
    expect(markdownToHtml('[a](https://x.dev/a_b_c)')).toBe('<a href="https://x.dev/a_b_c">a</a>');
  });

  it('does not treat underscores inside code as italic', () => {
    expect(markdownToHtml('`a_b_c`')).toBe('<code>a_b_c</code>');
  });
});

describe('round-trip', () => {
  const samples = [
    'Plain sentence.',
    'A **bold** and _em_ and `code` mix.',
    'Read the [official docs](https://editorjs.io/) today.',
    'Read the [old docs](http://example.org/guide) too.',
    'Mail [us](mailto:hi@x.dev) about it.',
    'Edge: `a_b` stays literal while _this_ is italic.',
    'A ==highlighted== phrase.',
    'Nested **bold with _em_ inside** it.',
  ];
  it('markdown -> html -> markdown is stable', () => {
    for (const md of samples) {
      expect(htmlToMarkdown(markdownToHtml(md))).toBe(md);
    }
  });
});

describe('link policy agrees with the lesson renderer', () => {
  // The defect this shares a grammar to prevent: the editor accepted a plain-http
  // link, the round-trip preserved it, and LessonSurface (https-only) rendered it to
  // the learner as literal square-bracket text.
  it('keeps http and mailto links as anchors in both directions', () => {
    expect(markdownToHtml('[docs](http://example.org)')).toBe(
      '<a href="http://example.org">docs</a>',
    );
    expect(htmlToMarkdown('<a href="http://example.org">docs</a>')).toBe(
      '[docs](http://example.org)',
    );
    expect(markdownToHtml('[us](mailto:hi@x.dev)')).toBe('<a href="mailto:hi@x.dev">us</a>');
  });

  it('never emits link syntax the renderer would refuse to follow', () => {
    // An href the lesson page will not render as a link must not survive as
    // brackets — the learner would just read the markup.
    expect(htmlToMarkdown('<a href="javascript:void 0">click</a>')).toBe('click');
    expect(htmlToMarkdown('<a href="/internal/page">click</a>')).toBe('click');
    expect(markdownToHtml('[click](javascript:void 0)')).toBe('[click](javascript:void 0)');
  });
});

describe('toPlainText', () => {
  it('drops all formatting', () => {
    expect(toPlainText('Big <b>bold</b> `code`')).toBe('Big bold code');
    expect(toPlainText('link [here](https://x.dev)')).toBe('link here');
    expect(toPlainText('a <mark>hot</mark> tip')).toBe('a hot tip');
  });

  it('keeps underscores that are part of an identifier', () => {
    expect(toPlainText('Use snake_case_names')).toBe('Use snake_case_names');
    expect(plainFieldText('The __init__ method')).toBe('The __init__ method');
    expect(plainFieldText('A _real_ emphasis')).toBe('A real emphasis');
  });
});
