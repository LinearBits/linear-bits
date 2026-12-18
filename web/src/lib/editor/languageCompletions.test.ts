import { CompletionContext, autocompletion } from '@codemirror/autocomplete';
import { EditorState, type Extension } from '@codemirror/state';
import { go } from '@codemirror/lang-go';
import { describe, expect, it } from 'vitest';
import {
  bracketAwareCompletionSource,
  dotMethodCompletionSource,
  emptyBracketCompletionSource,
  isAfterBracketOrComma,
  isInsideListCompletionNode,
  languageAutocompleteExtensions,
  runAutocompleteExtensions,
  shouldOfferEmptyBracketCompletions,
} from './languageCompletions';

function stateAt(docWithCursor: string, extensions: Extension) {
  const cursor = docWithCursor.indexOf('|');
  const doc = docWithCursor.replace('|', '');
  return EditorState.create({
    doc,
    selection: { anchor: cursor },
    extensions,
  });
}

function contextAt(docWithCursor: string, explicit = false): CompletionContext {
  const state = stateAt(docWithCursor, [go(), autocompletion()]);
  return new CompletionContext(state, state.selection.main.head, explicit);
}

describe('languageAutocompleteExtensions', () => {
  it('adds Go, Java, and Python completion sources and stays empty for unsupported languages', () => {
    expect(languageAutocompleteExtensions('go').length).toBeGreaterThan(0);
    expect(languageAutocompleteExtensions('golang').length).toBeGreaterThan(0);
    expect(languageAutocompleteExtensions('java').length).toBeGreaterThan(0);
    expect(languageAutocompleteExtensions('python').length).toBeGreaterThan(0);
    expect(languageAutocompleteExtensions('py').length).toBeGreaterThan(0);
    expect(languageAutocompleteExtensions('sql')).toEqual([]);
  });

  it('offers curated builtins, snippets, and dot methods for Go, Java, and Python', async () => {
    const queryLabels = async (lang: string, docWithCursor: string) => {
      const state = stateAt(docWithCursor, [
        autocompletion(),
        ...languageAutocompleteExtensions(lang),
      ]);
      const pos = state.selection.main.head;
      const ctx = new CompletionContext(state, pos, false);
      const sources = state.languageDataAt<
        (
          context: CompletionContext,
        ) =>
          | Promise<{ options: { label: string }[] } | null>
          | { options: { label: string }[] }
          | null
      >('autocomplete', pos);
      const labels = new Set<string>();
      for (const src of sources) {
        const res = await src(ctx);
        for (const opt of res?.options ?? []) labels.add(opt.label);
      }
      return labels;
    };

    const goWord = await queryLabels('golang', 'app|');
    expect(goWord.has('append')).toBe(true);
    expect(goWord.has('makeMap')).toBe(true);
    expect(goWord.has('sortSlice')).toBe(true);
    expect(goWord.has('for')).toBe(true);
    expect(goWord.has('return')).toBe(true);

    const goDot = await queryLabels('golang', 'sort.|');
    expect(goDot.has('Slice')).toBe(true);
    expect(goDot.has('Ints')).toBe(true);
    expect(goDot.has('append')).toBe(false);

    const javaWord = await queryLabels('java', 'Hash|');
    expect(javaWord.has('HashMap')).toBe(true);
    expect(javaWord.has('PriorityQueue')).toBe(true);

    const javaDot = await queryLabels('java', 'map.|');
    expect(javaDot.has('getOrDefault')).toBe(true);
    expect(javaDot.has('computeIfAbsent')).toBe(true);
    expect(javaDot.has('HashMap')).toBe(false);

    const pyWord = await queryLabels('python', 'enum|');
    expect(pyWord.has('enumerate')).toBe(true);
    expect(pyWord.has('defaultdict')).toBe(true);
    expect(pyWord.has('heappush')).toBe(true);

    const pyDot = await queryLabels('python', 'seen.|');
    expect(pyDot.has('setdefault')).toBe(true);
    expect(pyDot.has('popleft')).toBe(true);
    expect(pyDot.has('enumerate')).toBe(false);
  });
});

describe('dotMethodCompletionSource', () => {
  const source = dotMethodCompletionSource([
    { label: 'append', type: 'method', detail: 'list/deque.append(x)' },
    { label: 'getOrDefault', type: 'method' },
    { label: 'Println', type: 'function', detail: 'fmt.Println(a ...any)' },
    { label: 'sort', type: 'method', detail: 'Arrays.sort / Collections.sort' },
  ]);

  it('triggers right after a dot and replaces only the member suffix', async () => {
    const afterDot = await source(contextAt('seen.|'));
    expect(afterDot).not.toBeNull();
    expect(afterDot!.from).toBe(5);
    expect(afterDot!.options.map((o) => o.label)).toEqual([
      'append',
      'getOrDefault',
      'Println',
      'sort',
    ]);

    const withPrefix = await source(contextAt('seen.ap|'));
    expect(withPrefix).not.toBeNull();
    expect(withPrefix!.from).toBe(5);

    expect(await source(contextAt('seen|'))).toBeNull();
  });

  it('boosts receiver-matched package methods and ignores float literals or spread dots', async () => {
    const fmtDot = await source(contextAt('fmt.|'));
    expect(fmtDot).not.toBeNull();
    const printlnOpt = fmtDot!.options.find((o) => o.label === 'Println');
    const appendOpt = fmtDot!.options.find((o) => o.label === 'append');
    expect(printlnOpt?.boost).toBeGreaterThan(appendOpt?.boost ?? 0);

    const collectionsDot = await source(contextAt('Collections.|'));
    expect(collectionsDot).not.toBeNull();
    expect(collectionsDot!.options.find((o) => o.label === 'sort')?.boost).toBeGreaterThan(0);

    const dequeDot = await source(contextAt('deque.|'));
    expect(dequeDot).not.toBeNull();
    expect(dequeDot!.options.find((o) => o.label === 'append')?.boost).toBeGreaterThan(0);

    expect(await source(contextAt('3.|'))).toBeNull();
    expect(await source(contextAt('nums...|'))).toBeNull();
  });

  it('suppresses automatic dot completions inside line comments', async () => {
    expect(await source(contextAt('// seen.|'))).toBeNull();
    expect(await source(contextAt('// seen.|', true))).not.toBeNull();
  });
});

describe('bracket/list empty-prefix detection', () => {
  it('detects caret right after brackets or commas', () => {
    expect(isAfterBracketOrComma(contextAt('func findDuplicate(|)'))).toBe(true);
    expect(isAfterBracketOrComma(contextAt('func findDuplicate(a, |)'))).toBe(true);
    // After a param name the prior non-space char is an identifier, not `(`.
    expect(isAfterBracketOrComma(contextAt('func findDuplicate(nums |)'))).toBe(false);
    expect(isAfterBracketOrComma(contextAt('x := |'))).toBe(false);
    expect(isAfterBracketOrComma(contextAt('func findDuplicate(nums)|'))).toBe(false);
  });

  it('detects caret inside parameter-list syntax nodes', () => {
    expect(isInsideListCompletionNode(contextAt('func findDuplicate(|)'))).toBe(true);
    expect(isInsideListCompletionNode(contextAt('func findDuplicate(nums |)'))).toBe(true);
    expect(isInsideListCompletionNode(contextAt('x := |'))).toBe(false);
  });

  it('offers empty-prefix completions in either case', () => {
    expect(shouldOfferEmptyBracketCompletions(contextAt('func findDuplicate(|)'))).toBe(true);
    expect(shouldOfferEmptyBracketCompletions(contextAt('func findDuplicate(nums |)'))).toBe(true);
    expect(shouldOfferEmptyBracketCompletions(contextAt('x := |'))).toBe(false);
  });
});

describe('emptyBracketCompletionSource', () => {
  const source = emptyBracketCompletionSource([
    { label: 'int', type: 'type' },
    { label: 'string', type: 'type' },
  ]);

  it('offers completions inside empty closed parentheses', async () => {
    const result = await source(contextAt('func findDuplicate(|)'));
    expect(result).not.toBeNull();
    expect(result!.options.map((o) => o.label)).toEqual(['int', 'string']);
  });

  it('offers completions after a parameter name (type position)', async () => {
    const result = await source(contextAt('func findDuplicate(nums |)'));
    expect(result).not.toBeNull();
    expect(result!.options.map((o) => o.label)).toContain('int');
  });

  it('offers completions after a parameter comma', async () => {
    const result = await source(contextAt('func findDuplicate(a int, |)'));
    expect(result).not.toBeNull();
    expect(result!.options.map((o) => o.label)).toContain('int');
  });

  it('stays quiet while a word prefix is already being typed', async () => {
    expect(await source(contextAt('func findDuplicate(i|)'))).toBeNull();
  });

  it('stays quiet outside bracket/list positions unless explicit', async () => {
    expect(await source(contextAt('x := |'))).toBeNull();
    const explicit = await source(contextAt('x := |', true));
    expect(explicit).not.toBeNull();
  });
});

describe('bracketAwareCompletionSource', () => {
  const source = bracketAwareCompletionSource([
    { label: 'int', type: 'type' },
    { label: 'interface', type: 'keyword' },
  ]);

  it('matches word prefixes and empty bracket positions', async () => {
    const inside = await source(contextAt('func findDuplicate(|)'));
    expect(inside?.options.map((o) => o.label)).toEqual(['int', 'interface']);

    const typed = await source(contextAt('func findDuplicate(in|)'));
    expect(typed?.from).toBeGreaterThan(0);
    expect(typed?.options.map((o) => o.label)).toEqual(['int', 'interface']);
  });
});

describe('runAutocompleteExtensions', () => {
  it('returns nothing when both toggles are off', () => {
    expect(runAutocompleteExtensions({ lang: 'go' })).toEqual([]);
    expect(
      runAutocompleteExtensions({
        lang: 'go',
        language: false,
        ghost: false,
        solutionCode: 'func main() {}',
      }),
    ).toEqual([]);
  });

  it('enables language completions independently of ghost', () => {
    const languageOnly = runAutocompleteExtensions({ lang: 'go', language: true });
    expect(languageOnly.length).toBeGreaterThan(0);

    const withSolutionIgnored = runAutocompleteExtensions({
      lang: 'go',
      language: true,
      ghost: false,
      solutionCode: 'func main() {}',
    });
    expect(withSolutionIgnored.length).toBe(languageOnly.length);
  });

  it('enables ghost assist independently of language completions', () => {
    const ghostOnly = runAutocompleteExtensions({
      lang: 'go',
      ghost: true,
      solutionCode: 'func main() {}',
    });
    expect(ghostOnly.length).toBeGreaterThan(0);

    const languageOnly = runAutocompleteExtensions({ lang: 'go', language: true });
    expect(languageOnly.length).toBeGreaterThan(0);

    // Ghost-only should not grow when Java language extras would apply.
    const ghostJava = runAutocompleteExtensions({
      lang: 'java',
      ghost: true,
      solutionCode: 'class Main {}',
    });
    expect(ghostJava.length).toBe(ghostOnly.length);
  });

  it('skips ghost assist for blank reference', () => {
    expect(runAutocompleteExtensions({ lang: 'go', ghost: true, solutionCode: '   ' })).toEqual([]);
  });

  it('combines language and ghost when both are on', () => {
    const languageOnly = runAutocompleteExtensions({ lang: 'java', language: true });
    const both = runAutocompleteExtensions({
      lang: 'java',
      language: true,
      ghost: true,
      solutionCode: 'class Main {}',
    });
    expect(both.length).toBeGreaterThan(languageOnly.length);
  });
});

describe('inlined Go snippets', () => {
  /**
   * Both sources declare their snippets as `snippetCompletion(template, { label, detail,
   * type })`, so the copy can be compared with the package it was taken from.
   */
  const readSnippets = (source: string) =>
    [
      ...source.matchAll(
        /snippetCompletion\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*,\s*\{([^}]*)\}\s*\)/g,
      ),
    ].map(([, quoted = '', fields = '']) => ({
      template: JSON.parse(
        quoted.startsWith("'")
          ? `"${quoted.slice(1, -1).replace(/\\'/g, "'").replace(/"/g, '\\"')}"`
          : quoted,
      ) as string,
      // Any option, not just quoted ones: a numeric `boost` upstream would change
      // ranking, and a copy without it has to fail.
      ...Object.fromEntries(
        [...fields.matchAll(/(\w+):\s*([^,\n]+)/g)].map(([, key = '', value = '']) => [
          key,
          value.trim().replace(/^['"]|['"]$/g, ''),
        ]),
      ),
    }));

  it('matches @codemirror/lang-go snippet for snippet', async () => {
    const [{ readFileSync }, { createRequire }] = await Promise.all([
      import('node:fs'),
      import('node:module'),
    ]);
    const packagePath = createRequire(import.meta.url).resolve('@codemirror/lang-go');
    const fromPackage = readSnippets(readFileSync(packagePath, 'utf8'));
    const copySource = readFileSync(new URL('./languageCompletions.ts', import.meta.url), 'utf8');
    // The file also holds Java and Python snippets, so read only the Go block.
    const goBlock = copySource.slice(copySource.indexOf('const GO_SNIPPETS'));
    const fromCopy = readSnippets(goBlock.slice(0, goBlock.indexOf('\n];')));

    expect(fromPackage.length).toBeGreaterThan(0);
    expect(fromCopy).toEqual(fromPackage);
  });
});
