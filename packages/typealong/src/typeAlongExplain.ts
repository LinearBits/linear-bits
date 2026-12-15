/**
 * Heuristic, real-time line explainer for the Type-along surface.
 *
 * Given a single line of source, it recognises common code constructs
 * (declarations, pointers, for/while loops, conditionals, returns, calls…) and
 * returns a plain-English explanation plus "pointers" — labelled references to
 * the notable tokens on the line. Loops and blocks get a structured anatomy so
 * they can be shown as a diagram. It is purely pattern-based (Go / Python /
 * JS-TS / Java / C-family), so it needs no per-problem authoring, and is pure so
 * it can be unit-tested in isolation.
 */

export type ExplainKind =
  | 'package'
  | 'import'
  | 'func'
  | 'for'
  | 'while'
  | 'foreach'
  | 'if'
  | 'elif'
  | 'else'
  | 'return'
  | 'declare'
  | 'assign'
  | 'append'
  | 'call'
  | 'close'
  | 'comment'
  | 'stmt';

interface ExplainPointer {
  /** The exact token as it appears in the code. */
  token: string;
  /** What that token is / does. */
  note: string;
}

export interface LineExplain {
  kind: ExplainKind;
  /** Short label, e.g. "For loop". */
  title: string;
  /** One-sentence plain-English explanation. */
  summary: string;
  /** Labelled references to tokens on the line. */
  pointers: ExplainPointer[];
  /** For loops: the three parts, shown as a diagram. */
  anatomy?: { label: string; token: string }[];
}

const TITLES: Record<ExplainKind, string> = {
  package: 'Package',
  import: 'Import',
  func: 'Function',
  for: 'For loop',
  while: 'While loop',
  foreach: 'Iterate',
  if: 'Condition',
  elif: 'Else-if',
  else: 'Else',
  return: 'Return',
  declare: 'Declare',
  assign: 'Assign',
  append: 'Append',
  call: 'Call',
  close: 'Block end',
  comment: 'Comment',
  stmt: 'Statement',
};

/** Scan a line for notable sub-tokens worth pointing at (address-of, index…). */
function tokenPointers(line: string): ExplainPointer[] {
  const out: ExplainPointer[] = [];
  const seen = new Set<string>();
  const add = (token: string, note: string) => {
    if (seen.has(token)) return;
    seen.add(token);
    out.push({ token, note });
  };
  let m: RegExpExecArray | null;

  // A unary `&`/`*` sits in an operand position (start, or after whitespace or an
  // opening/separator char) — not right after a value, which would make it the
  // binary AND / multiply operator.
  const isUnaryPrefix = (idx: number): boolean => {
    if (idx <= 0) return true;
    const before = line[idx - 1]!;
    return before === ' ' || before === '\t' || '([{,=;:'.includes(before);
  };

  const addr = /&([A-Za-z_]\w*)/g;
  while ((m = addr.exec(line)))
    if (isUnaryPrefix(m.index)) add(m[0]!, `the memory address of \`${m[1]}\``);

  const ptrType = /\*([A-Za-z_]\w*)/g;
  while ((m = ptrType.exec(line))) if (isUnaryPrefix(m.index)) add(m[0]!, `pointer to \`${m[1]}\``);

  const index = /([A-Za-z_]\w*)\[([^\]]+)\]/g;
  while ((m = index.exec(line))) add(m[0]!, `element \`${m[2]}\` of \`${m[1]}\``);

  const lenCall = /\blen\(([^)]+)\)/g;
  while ((m = lenCall.exec(line))) add(m[0]!, `the length of \`${m[1]}\``);

  const inc = /([A-Za-z_]\w*)\+\+/g;
  while ((m = inc.exec(line))) add(m[0]!, `increment \`${m[1]}\` by one`);

  const dec = /([A-Za-z_]\w*)--/g;
  while ((m = dec.exec(line))) add(m[0]!, `decrement \`${m[1]}\` by one`);

  return out;
}

function make(
  kind: ExplainKind,
  summary: string,
  pointers: ExplainPointer[] = [],
  anatomy?: { label: string; token: string }[],
): LineExplain {
  return { kind, title: TITLES[kind], summary, pointers, ...(anatomy ? { anatomy } : {}) };
}

/**
 * Explain one line of source. Returns null for a blank line.
 */
export function explainLine(raw: string): LineExplain | null {
  const line = raw.trim();
  if (line === '') return null;

  // Comment. A leading `*` is a block-comment continuation only before a space, `/` or
  // end of line (`*res = …` is a pointer write), and `#include`-style directives are code.
  if (
    /^(?:\/\/|\/\*|\*(?:[\s/]|$)|#(?!(?:include|define|pragma|ifn?def|endif|undef)\b))/.test(line)
  ) {
    return make('comment', 'A note for the reader — ignored when the program runs.');
  }

  // Package / import
  let m = line.match(/^package\s+(\w+)/);
  if (m) return make('package', `This file belongs to the \`${m[1]}\` package.`);
  m = line.match(/^(?:import|from|using|#include)\b(.*)/);
  if (m) {
    const what = m[1]!.replace(/["'<>;]/g, '').trim() || 'a library';
    return make('import', `Pulls in \`${what}\` so its code can be used here.`);
  }

  // Function definition
  m = line.match(/^(?:func|function|def|fn)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/);
  if (m) {
    const name = m[1]!;
    const params = m[2]!.trim();
    const ptrs: ExplainPointer[] = [{ token: name, note: 'the function name' }];
    if (params) ptrs.push({ token: params, note: 'the inputs it receives' });
    return make(
      'func',
      params
        ? `Defines \`${name}\`, which takes ${params.split(',').length} input(s) and runs the block below.`
        : `Defines \`${name}\`, which runs the block below.`,
      ptrs,
    );
  }

  // Infinite loop: for {  |  while (true) {  |  for (;;) {
  if (/^(?:for|while)\s*(?:\(\s*(?:true|;;)?\s*\))?\s*\{?\s*$/.test(line)) {
    return make('for', 'Loops forever — until a `break` or `return` exits it.');
  }

  // For loop — C-style (init; cond; step)
  m = line.match(/^for\s*\(?\s*([^;]+);\s*([^;]+);\s*([^){]+)\)?\s*\{?$/);
  if (m) {
    const [init, cond, step] = [m[1]!.trim(), m[2]!.trim(), m[3]!.trim()];
    return make(
      'for',
      `A counting loop: start at \`${init}\`, keep going while \`${cond}\`, and \`${step}\` after every pass.`,
      tokenPointers(line),
      [
        { label: 'start', token: init },
        { label: 'while', token: cond },
        { label: 'each pass', token: step },
      ],
    );
  }

  // For-each / range
  m = line.match(/^for\s+(.+?)\s+(?::=\s*range|in)\s+(.+?)\s*[:{]?\s*$/);
  if (m) {
    const vars = m[1]!.trim();
    const coll = m[2]!.trim();
    return make(
      'foreach',
      `Walks through every item of \`${coll}\`, binding it to \`${vars}\` each time.`,
      [
        { token: coll, note: 'the collection being iterated' },
        { token: vars, note: 'the loop variable(s)' },
      ],
    );
  }

  // Java / C++ enhanced for: for (int x : nums) {
  m = line.match(/^for\s*\(\s*([^;]+?)\s*:\s*([^;]+?)\s*\)\s*\{?\s*$/);
  if (m) {
    const vars = m[1]!
      .trim()
      .split(/\s+/)
      .pop()!
      .replace(/^[&*]+/, '');
    const coll = m[2]!.trim();
    return make(
      'foreach',
      `Walks through every item of \`${coll}\`, binding it to \`${vars}\` each time.`,
      [
        { token: coll, note: 'the collection being iterated' },
        { token: vars, note: 'the loop variable(s)' },
      ],
    );
  }

  // While / bare-condition Go loop
  m = line.match(/^(?:while|for)\s+(.+?)\s*[:{]?\s*$/);
  if (m && !line.includes(';')) {
    const cond = m[1]!.trim();
    return make(
      'while',
      `Repeats the block as long as \`${cond}\` stays true.`,
      tokenPointers(line),
      [{ label: 'while', token: cond }],
    );
  }

  // if / else if / elif / else
  m = line.match(/^\}?\s*else\s+if\s*\(?\s*(.+?)\s*\)?\s*[:{]?\s*$/);
  if (m)
    return make(
      'elif',
      `Otherwise, if \`${m[1]!.trim()}\`, run this block instead.`,
      tokenPointers(line),
    );
  m = line.match(/^elif\s+(.+?)\s*:?\s*$/);
  if (m)
    return make(
      'elif',
      `Otherwise, if \`${m[1]!.trim()}\`, run this block instead.`,
      tokenPointers(line),
    );
  if (/^\}?\s*else\s*[:{]?\s*$/.test(line))
    return make('else', 'Runs when none of the conditions above were true.');
  m = line.match(/^if\s*\(?\s*(.+?)\s*\)?\s*[:{]?\s*$/);
  if (m) {
    const cond = m[1]!.trim();
    return make('if', `Only runs this block when \`${cond}\` is true.`, tokenPointers(line), [
      { label: 'when', token: cond },
    ]);
  }

  // return
  m = line.match(/^return\b\s*(.*)$/);
  if (m) {
    const expr = m[1]!.trim().replace(/;$/, '');
    return expr
      ? make(
          'return',
          `Hands \`${expr}\` back to whoever called this function and stops here.`,
          tokenPointers(line),
        )
      : make('return', 'Exits the function early with no value.');
  }

  // append(...)
  m = line.match(/^([A-Za-z_][\w.[\]]*)\s*=\s*append\(\s*\1\s*,\s*(.+)\)\s*;?\s*$/);
  if (m)
    return make(
      'append',
      `Adds \`${m[2]!.trim()}\` to the end of \`${m[1]}\`.`,
      tokenPointers(line),
    );

  // Declarations & assignments
  //   Go pointer: var p *int = &x
  m = line.match(/^var\s+([A-Za-z_]\w*)\s+\*(\w+)\s*=\s*(.+?)\s*;?\s*$/);
  if (m)
    return make(
      'declare',
      `Declares \`${m[1]}\` as a pointer to a \`${m[2]}\`, holding \`${m[3]!.trim()}\`.`,
      tokenPointers(line),
    );
  //   Go typed: var name type = val   |   var name type
  m = line.match(/^var\s+([A-Za-z_]\w*)\s+([\w[\]*]+)\s*(?:=\s*(.+?))?\s*;?\s*$/);
  if (m)
    return make(
      'declare',
      m[3]
        ? `Declares \`${m[1]}\` (a \`${m[2]}\`) and sets it to \`${m[3]!.trim()}\`.`
        : `Declares \`${m[1]}\` of type \`${m[2]}\`.`,
      tokenPointers(line),
    );
  //   Go short / JS const-let: name := val  |  const name = val
  //   `=(?![=>])` so a comparison like `x == y` is not read as an assignment.
  m = line.match(/^(?:const\s+|let\s+|final\s+)?([A-Za-z_]\w*)\s*:?=(?![=>])\s*(.+?)\s*;?\s*$/);
  if (m) {
    const declared = /:=|^\s*(?:const|let|var|final)\b/.test(line);
    return make(
      declared ? 'declare' : 'assign',
      declared
        ? `Creates \`${m[1]}\` and sets it to \`${m[2]!.trim()}\`.`
        : `Sets \`${m[1]}\` to \`${m[2]!.trim()}\`.`,
      tokenPointers(line),
    );
  }
  //   C/Java typed: int name = val
  m = line.match(/^([A-Za-z_][\w<>[\]]*)\s+([A-Za-z_]\w*)\s*=\s*(.+?)\s*;?\s*$/);
  if (m)
    return make(
      'declare',
      `Declares \`${m[2]}\` (a \`${m[1]}\`) and sets it to \`${m[3]!.trim()}\`.`,
      tokenPointers(line),
    );

  // Assignment — incl. indexed (out[i]) / member (obj.x) LHS and compound ops.
  // `=(?![=>])` keeps a comparison like `x == y` from matching.
  m = line.match(/^([A-Za-z_][\w.[\]]*)\s*([+\-*/%]=|=(?![=>]))\s*(.+?)\s*;?\s*$/);
  if (m) {
    const [, lhs, op, rhsRaw] = m;
    const rhs = rhsRaw!.trim();
    const phrasing: Record<string, string> = {
      '=': `Sets \`${lhs}\` to \`${rhs}\`.`,
      '+=': `Increases \`${lhs}\` by \`${rhs}\`.`,
      '-=': `Decreases \`${lhs}\` by \`${rhs}\`.`,
      '*=': `Multiplies \`${lhs}\` by \`${rhs}\`.`,
      '/=': `Divides \`${lhs}\` by \`${rhs}\`.`,
      '%=': `Sets \`${lhs}\` to \`${lhs}\` mod \`${rhs}\`.`,
    };
    return make('assign', phrasing[op!] ?? phrasing['=']!, tokenPointers(line));
  }

  // Bare block end
  if (/^[}\])]+;?$/.test(line)) return make('close', 'Closes the block opened above.');

  // Bare call: foo(args)
  m = line.match(/^([A-Za-z_][\w.]*)\(([^)]*)\)\s*;?\s*$/);
  if (m) return make('call', `Runs \`${m[1]}\`.`, tokenPointers(line));

  // Fallback
  const ptrs = tokenPointers(line);
  return make('stmt', 'Runs this step of the algorithm.', ptrs);
}
