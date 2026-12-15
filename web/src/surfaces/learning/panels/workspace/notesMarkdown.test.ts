import { describe, expect, it } from 'vitest';
import { renderNotesMarkdown } from './notesMarkdown';

describe('renderNotesMarkdown', () => {
  it('returns empty for blank input', () => {
    expect(renderNotesMarkdown('')).toBe('');
    expect(renderNotesMarkdown('   \n  ')).toBe('');
  });

  it('escapes HTML before applying markdown', () => {
    const html = renderNotesMarkdown('<script>alert(1)</script>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('renders headings, bold, and bullets', () => {
    const html = renderNotesMarkdown('# Title\n\n- one\n- **two**');
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<ul>');
    expect(html).toContain('<li>one</li>');
    expect(html).toContain('<strong>two</strong>');
  });

  it('joins paragraph lines with <br/>', () => {
    const html = renderNotesMarkdown('line a\nline b');
    expect(html).toBe('<p>line a<br/>line b</p>');
  });

  describe('inline emphasis', () => {
    it('renders each emphasis marker at a word boundary', () => {
      expect(
        renderNotesMarkdown(
          'this is _important_ and **bold** and *em* and __strong__ and ~~gone~~',
        ),
      ).toBe(
        '<p>this is <em>important</em> and <strong>bold</strong> and <em>em</em> and <strong>strong</strong> and <del>gone</del></p>',
      );
      expect(renderNotesMarkdown('(_x_) then "_y_"')).toBe(
        '<p>(<em>x</em>) then &quot;<em>y</em>&quot;</p>',
      );
    });

    // A coding product writes snake_case everywhere. CommonMark does not open or
    // close `_` emphasis inside a word, and neither may the preview.
    it('leaves underscores inside identifiers alone', () => {
      expect(renderNotesMarkdown('use left_ptr and right_ptr here')).toBe(
        '<p>use left_ptr and right_ptr here</p>',
      );
      expect(renderNotesMarkdown('a_b_c, snake_case_name, trailing_ and _leading')).toBe(
        '<p>a_b_c, snake_case_name, trailing_ and _leading</p>',
      );
    });

    it('keeps an identifier inside real emphasis', () => {
      expect(renderNotesMarkdown('call _the snake_case helper_ next')).toBe(
        '<p>call <em>the snake_case helper</em> next</p>',
      );
    });

    it('does not open emphasis on spaced asterisks', () => {
      expect(renderNotesMarkdown('O(n * m) and O(k * l)')).toBe('<p>O(n * m) and O(k * l)</p>');
      expect(renderNotesMarkdown('2 ** 10 vs 3 ** 2')).toBe('<p>2 ** 10 vs 3 ** 2</p>');
    });

    it('leaves an unpaired marker as text', () => {
      expect(renderNotesMarkdown('a lone * star and a lone _ bar and __ pair')).toBe(
        '<p>a lone * star and a lone _ bar and __ pair</p>',
      );
    });
  });

  describe('code spans', () => {
    it('keeps emphasis markers inside a code span literal', () => {
      expect(renderNotesMarkdown('`__init__` and `a*b*c`')).toBe(
        '<p><code>__init__</code> and <code>a*b*c</code></p>',
      );
      expect(renderNotesMarkdown('call `my_func_a` then `my_func_b`')).toBe(
        '<p>call <code>my_func_a</code> then <code>my_func_b</code></p>',
      );
      expect(renderNotesMarkdown('`**not bold**` and `~~not struck~~`')).toBe(
        '<p><code>**not bold**</code> and <code>~~not struck~~</code></p>',
      );
    });

    it('keeps emphasis that wraps a code span', () => {
      expect(renderNotesMarkdown('**the `__init__` hook** and _a `b_c` d_')).toBe(
        '<p><strong>the <code>__init__</code> hook</strong> and <em>a <code>b_c</code> d</em></p>',
      );
    });

    it('escapes HTML inside a code span', () => {
      expect(renderNotesMarkdown('`<b>&</b>`')).toBe(
        '<p><code>&lt;b&gt;&amp;&lt;/b&gt;</code></p>',
      );
    });

    it('works inside headings and bullets', () => {
      expect(renderNotesMarkdown('## see `a_b_c`\n- use `x*y*z` and _it_')).toBe(
        '<h2>see <code>a_b_c</code></h2><ul><li>use <code>x*y*z</code> and <em>it</em></li></ul>',
      );
    });

    it('cannot be tricked into replaying a span by typing the placeholder characters', () => {
      expect(renderNotesMarkdown('`a` \uE0000\uE001 \uE0001\uE001')).toBe(
        '<p><code>a</code> 0 1</p>',
      );
    });
  });

  describe('safety', () => {
    const allowedTag = /^<\/?(p|br|ul|li|strong|em|code|del|h1|h2|h3)\/?>$/;

    // mulberry32: a seeded generator keeps a failing case reproducible.
    function seeded(seed: number) {
      let a = seed;
      return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    it('only ever emits the allow-listed bare tags, whatever the input', () => {
      // prettier-ignore
      const alphabet = [
        '<', '>', '"', "'", '&', '*', '_', '`', '~', '#', '-', ' ', '\n', 'a', 'b', 'script',
        'img', 'onerror=', '=', '/', '&lt;', '&#60;', '**', '__', '~~', '\\', '(', ')', '[', ']',
        '\uE000', '\uE001', '0', '1', '`x`', ' _', '_ ', ' *', '* ',
      ];
      const next = seeded(20260930);
      for (let i = 0; i < 30_000; i += 1) {
        let input = '';
        for (let j = 1 + Math.floor(next() * 24); j > 0; j -= 1) {
          input += alphabet[Math.floor(next() * alphabet.length)];
        }
        const html = renderNotesMarkdown(input);
        for (const tag of html.match(/<[^>]*>?/g) ?? []) {
          if (!allowedTag.test(tag)) throw new Error(`${JSON.stringify(input)} -> ${html}`);
        }
        if (/[\uE000\uE001]/.test(html)) {
          throw new Error(`placeholder leaked: ${JSON.stringify(input)}`);
        }
      }
    });

    it('stays linear on input that opens many markers it can never close', () => {
      const html = renderNotesMarkdown(
        ['_a ', '*a ', '**a ', '__a ', '~~a ', '`a '].map((unit) => unit.repeat(20_000)).join('\n'),
      );
      expect(html.startsWith('<p>')).toBe(true);
    });
  });
});
