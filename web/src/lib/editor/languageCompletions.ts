import {
  acceptCompletion,
  autocompletion,
  completeAnyWord,
  completeFromList,
  completionStatus,
  snippetCompletion,
  startCompletion,
  type Completion,
  type CompletionContext,
  type CompletionSource,
} from '@codemirror/autocomplete';
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import type { SyntaxNode } from '@lezer/common';
import { EditorState, Prec, type Extension } from '@codemirror/state';
import { EditorView, keymap, tooltips } from '@codemirror/view';
import { normalizeEditorLanguage } from './languageAliases';
import { solutionAutocompleteExtensions } from './solutionAutocomplete';
import {
  JAVA_COMPLETIONS,
  JAVA_DOT_COMPLETIONS,
  PYTHON_COMPLETIONS,
  PYTHON_DOT_COMPLETIONS,
} from './javaPythonCompletions';
import { GO_BUILTIN_COMPLETIONS, GO_DOT_COMPLETIONS, GO_KEYWORDS } from './goCompletionExtras';

/** Syntax nodes where an empty caret should still offer completions. */
const LIST_COMPLETION_NODES = new Set([
  'Parameters',
  'Parameter',
  'Arguments',
  'TypeArgs',
  'TypeParams',
  'SpecList',
]);

/** Syntax nodes where automatic typing completions should stay quiet. */
const COMMENT_OR_STRING_NODES = new Set([
  'String',
  'RawString',
  'InterpretedString',
  'FormatString',
  'ContinuedString',
  'StringLiteral',
  'TextBlock',
  'CharacterLiteral',
  'RuneLiteral',
  'Rune',
  'LineComment',
  'BlockComment',
  'Comment',
]);

/**
 * Go snippets, copied from @codemirror/lang-go 6.0.1 so this module does not import
 * the grammar pack: a static import pinned the Go parser onto every editor chunk and
 * defeated languageExtension.ts's per-language loading. A test keeps the copy in
 * step with the package: languageCompletions.test.ts parses both sources.
 */
const GO_SNIPPETS: readonly Completion[] = [
  snippetCompletion('func ${name}(${params}) ${type} {\n\t${}\n}', {
    label: 'func',
    detail: 'declaration',
    type: 'keyword',
  }),
  snippetCompletion('func (${receiver}) ${name}(${params}) ${type} {\n\t${}\n}', {
    label: 'func',
    detail: 'method declaration',
    type: 'keyword',
  }),
  snippetCompletion('var ${name} = ${value}', {
    label: 'var',
    detail: 'declaration',
    type: 'keyword',
  }),
  snippetCompletion('type ${name} ${type}', {
    label: 'type',
    detail: 'declaration',
    type: 'keyword',
  }),
  snippetCompletion('const ${name} = ${value}', {
    label: 'const',
    detail: 'declaration',
    type: 'keyword',
  }),
  snippetCompletion('type ${name} = ${type}', {
    label: 'type',
    detail: 'alias declaration',
    type: 'keyword',
  }),
  snippetCompletion('for ${init}; ${test}; ${update} {\n\t${}\n}', {
    label: 'for',
    detail: 'loop',
    type: 'keyword',
  }),
  snippetCompletion('for ${i} := range ${value} {\n\t${}\n}', {
    label: 'for',
    detail: 'range',
    type: 'keyword',
  }),
  snippetCompletion('select {\n\t${}\n}', {
    label: 'select',
    detail: 'statement',
    type: 'keyword',
  }),
  snippetCompletion('case ${}:\n${}', { label: 'case', type: 'keyword' }),
  snippetCompletion('switch ${} {\n\t${}\n}', {
    label: 'switch',
    detail: 'statement',
    type: 'keyword',
  }),
  snippetCompletion('switch ${}.(${type}) {\n\t${}\n}', {
    label: 'switch',
    detail: 'type statement',
    type: 'keyword',
  }),
  snippetCompletion('if ${} {\n\t${}\n}', { label: 'if', detail: 'block', type: 'keyword' }),
  snippetCompletion('if ${} {\n\t${}\n} else {\n\t${}\n}', {
    label: 'if',
    detail: '/ else block',
    type: 'keyword',
  }),
  snippetCompletion('import ${name} "${module}"\n${}', {
    label: 'import',
    detail: 'declaration',
    type: 'keyword',
  }),
];

const GO_COMPLETIONS: Completion[] = [
  ...GO_BUILTIN_COMPLETIONS,
  ...GO_KEYWORDS.map((label): Completion => ({ label, type: 'keyword' })),
  ...GO_SNIPPETS,
];

function isInsideCommentOrString(context: CompletionContext): boolean {
  const tree = syntaxTree(context.state);
  for (let node: SyntaxNode | null = tree.resolveInner(context.pos, -1); node; node = node.parent) {
    if (COMMENT_OR_STRING_NODES.has(node.name)) return true;
    if (node.type.isTop) break;
  }
  return false;
}

/**
 * True when the cursor sits right after `(`, `[`, `{`, or `,` (with only
 * whitespace in between). closeBrackets leaves the caret here inside `()`.
 */
export function isAfterBracketOrComma(context: CompletionContext): boolean {
  const { state, pos } = context;
  let i = pos - 1;
  while (i >= 0) {
    const ch = state.sliceDoc(i, i + 1);
    if (ch === ' ' || ch === '\t') {
      i -= 1;
      continue;
    }
    return ch === '(' || ch === '[' || ch === '{' || ch === ',';
  }
  return false;
}

/** True when the syntax tree says the caret is inside a param/arg/type list. */
export function isInsideListCompletionNode(context: CompletionContext): boolean {
  // Wait for the Go/Java tree under load — syntaxTree() can still be partial
  // when the language worker is busy, which made empty-paren detection flake.
  const tree = ensureSyntaxTree(context.state, context.pos + 1, 200) ?? syntaxTree(context.state);
  for (let node: SyntaxNode | null = tree.resolveInner(context.pos, -1); node; node = node.parent) {
    if (LIST_COMPLETION_NODES.has(node.name)) return true;
    if (node.type.isTop) break;
  }
  return false;
}

/** Empty-prefix completions are allowed in bracket/list positions (or explicit). */
export function shouldOfferEmptyBracketCompletions(context: CompletionContext): boolean {
  return context.explicit || isAfterBracketOrComma(context) || isInsideListCompletionNode(context);
}

/**
 * Fills the empty-prefix gap inside closed brackets. Word-prefix typing is left
 * to lang-pack / other sources so labels don't duplicate.
 */
export function emptyBracketCompletionSource(list: Completion[]): CompletionSource {
  return (context) => {
    if (!context.explicit && isInsideCommentOrString(context)) return null;
    if (context.matchBefore(/\w+$/)) return null;
    if (!shouldOfferEmptyBracketCompletions(context)) return null;
    return {
      from: context.pos,
      options: list,
      validFor: /\w*$/,
    };
  };
}

/** Word-aware list that also opens inside empty brackets / after commas. */
export function bracketAwareCompletionSource(list: Completion[]): CompletionSource {
  return (context) => {
    if (!context.explicit && isInsideCommentOrString(context)) return null;
    // Yield to dot-method completion when preceded by `.`.
    if (context.matchBefore(/\.\w*$/)) return null;
    const word = context.matchBefore(/\w*$/);
    if (!word) return null;
    if (word.text.length === 0 && !shouldOfferEmptyBracketCompletions(context)) {
      return null;
    }
    return {
      from: word.from,
      options: list,
      validFor: /\w*$/,
    };
  };
}

function detailMatchesReceiver(detail: string | undefined, receiverLower: string): boolean {
  if (!detail || !receiverLower) return false;
  const head = detail.split('(')[0]?.toLowerCase() ?? '';
  const tokens = head.split(/[\s/]+/);
  return tokens.some((token) => token === receiverLower || token.startsWith(`${receiverLower}.`));
}

/** Member / method completion source triggered immediately after `.` or `.<prefix>`. */
export function dotMethodCompletionSource(list: readonly Completion[]): CompletionSource {
  return (context) => {
    if (!context.explicit && isInsideCommentOrString(context)) return null;
    const match = context.matchBefore(/(?:[A-Za-z_$][\w$]*|[)\]"'])\.\w*$/);
    if (!match) return null;
    const dotIndex = match.text.lastIndexOf('.');
    const receiver = match.text.slice(0, dotIndex).trim();
    const receiverLower = receiver.toLowerCase();
    const hasReceiverMatch =
      receiverLower.length > 0 &&
      list.some((item) => detailMatchesReceiver(item.detail, receiverLower));
    const options = hasReceiverMatch
      ? list.map((item) =>
          detailMatchesReceiver(item.detail, receiverLower)
            ? { ...item, boost: (item.boost ?? 0) + 25 }
            : item,
        )
      : list;
    return {
      from: match.from + dotIndex + 1,
      options,
      validFor: /^\w*$/,
    };
  };
}

function nonDotWordCompletionSource(list?: Completion[]): CompletionSource {
  const inner = list ? completeFromList(list) : completeAnyWord;
  return (context) => {
    if (!context.explicit && isInsideCommentOrString(context)) return null;
    if (context.matchBefore(/\.\w*$/)) return null;
    return inner(context);
  };
}

function sourcesForLanguage(lang?: string): CompletionSource[] {
  const normalized = normalizeEditorLanguage(lang);

  if (normalized === 'java') {
    return [
      bracketAwareCompletionSource(JAVA_COMPLETIONS),
      dotMethodCompletionSource(JAVA_DOT_COMPLETIONS),
      nonDotWordCompletionSource(),
    ];
  }

  if (normalized === 'go') {
    return [
      bracketAwareCompletionSource(GO_COMPLETIONS),
      dotMethodCompletionSource(GO_DOT_COMPLETIONS),
      nonDotWordCompletionSource(),
    ];
  }

  if (normalized === 'python') {
    return [
      bracketAwareCompletionSource(PYTHON_COMPLETIONS),
      dotMethodCompletionSource(PYTHON_DOT_COMPLETIONS),
      nonDotWordCompletionSource(),
    ];
  }

  return [];
}

/** Extra language completion sources beyond what each lang pack registers. */
export function languageAutocompleteExtensions(lang?: string): Extension[] {
  // Built once per editor, not inside the languageData callback: CodeMirror
  // calls that on every completion query, and a fresh source closure each time
  // both rebuilt the lists and defeated the autocompleter's result reuse.
  const sources = sourcesForLanguage(lang);
  if (sources.length === 0) return [];
  const data = sources.map((autocomplete) => ({ autocomplete }));
  return [EditorState.languageData.of(() => data)];
}

const triggerOnDotUpdate = EditorView.updateListener.of((update) => {
  if (!update.docChanged || update.state.readOnly) return;
  if (completionStatus(update.state) !== null) return;
  const pos = update.state.selection.main.head;
  if (!update.changes.touchesRange(pos, pos)) return;
  const line = update.state.doc.lineAt(pos);
  const before = line.text.slice(Math.max(0, pos - line.from - 64), pos - line.from);
  if (/(?:[A-Za-z_$][\w$]*|[)\]"'])\.$/.test(before)) {
    startCompletion(update.view);
  }
});

function languageCompletionUi(lang?: string): Extension {
  const sources = sourcesForLanguage(lang);
  return [
    ...(typeof document !== 'undefined' && document.body
      ? [tooltips({ parent: document.body })]
      : []),
    autocompletion({
      activateOnTyping: true,
      activateOnTypingDelay: 25,
      interactionDelay: 15,
      selectOnOpen: true,
      maxRenderedOptions: 40,
      icons: true,
      activateOnCompletion: (completion) => completion.label.endsWith('.'),
      tooltipClass: () => 'cm-tooltip-autocomplete--studio',
      ...(sources.length > 0 ? { override: sources } : {}),
    }),
    triggerOnDotUpdate,
    Prec.highest(keymap.of([{ key: 'Tab', run: acceptCompletion }])),
  ];
}

/** Compose Run-editor language and/or solution-ghost stacks independently. */
export function runAutocompleteExtensions(opts: {
  lang?: string;
  solutionCode?: string;
  language?: boolean;
  ghost?: boolean;
}): Extension[] {
  const language = opts.language ?? false;
  const ghost = opts.ghost ?? false;
  const extensions: Extension[] = [];

  if (language) {
    // languageCompletionUi registers `override: sources`, which supersedes languageData.
    extensions.push(languageCompletionUi(opts.lang));
  }

  if (ghost && opts.solutionCode) {
    extensions.push(...solutionAutocompleteExtensions(opts.solutionCode));
  }

  return extensions;
}
