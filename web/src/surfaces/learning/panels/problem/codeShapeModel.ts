import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { languageExtension } from '@/lib/editor/languageExtension';

export type CodeShapeKind = 'loop' | 'condition' | 'return';

export interface CodeShapeNode {
  id: string;
  kind: CodeShapeKind;
  line: number;
  depth: number;
  label: string;
  source: string;
  parentLoopId: string | null;
  parentConditionId: string | null;
  scopeId: string;
}

export interface CodeShapeModel {
  nodes: CodeShapeNode[];
  lineCount: number;
  maxDepth: number;
  counts: Record<CodeShapeKind, number>;
}

interface LoopContext {
  id: string;
  indent: number;
  bodyBraceDepth: number;
}

const LOOP_PATTERN = /\b(for|while)\b/;
const CONDITION_PATTERN = /\b(else\s+if|elif|if|switch|select|match)\b/;
const RETURN_PATTERN = /\breturn\b/;
const LOOP_NODE_NAMES = new Set([
  'ForStatement',
  'WhileStatement',
  'EnhancedForStatement',
  'DoStatement',
]);
const CONDITION_NODE_NAMES = new Set([
  'IfStatement',
  'SwitchStatement',
  'TypeSwitchStatement',
  'SelectStatement',
  'ConditionalExpression',
  'TernaryExpression',
  'MatchStatement',
]);
const RETURN_NODE_NAMES = new Set(['ReturnStatement']);
const FUNCTION_SCOPE_NODE_NAMES = new Set([
  'FunctionDefinition',
  'FunctionDeclaration',
  'FunctionExpression',
  'FunctionDecl',
  'FunctionLiteral',
  'MethodDecl',
  'MethodDeclaration',
  'ConstructorDeclaration',
  'LambdaExpression',
  'ArrowFunction',
]);

function lastValue<T>(values: readonly T[]): T | undefined {
  return values[values.length - 1];
}

function compactLabel(source: string, kind: CodeShapeKind): string {
  const clean = source.replace(/[{}]/g, ' ').replace(/:\s*$/, '').replace(/\s+/g, ' ').trim();
  const prefix = kind === 'loop' ? 'orbit' : kind === 'condition' ? 'gate' : 'exit';
  const limit = kind === 'return' ? 42 : 48;
  const text = clean.length > limit ? `${clean.slice(0, limit - 1).trimEnd()}…` : clean;
  return `${prefix} · ${text || kind}`;
}

function indentationOf(line: string): number {
  let width = 0;
  for (const character of line) {
    if (character === ' ') width += 1;
    else if (character === '\t') width += 2;
    else break;
  }
  return width;
}

function executableSource(line: string): string {
  return line
    .replace(/^\s+/, '')
    .replace(/\s*(?:\/\/|#).*/, '')
    .trim();
}

function countCharacter(source: string, character: string): number {
  return [...source].filter((candidate) => candidate === character).length;
}

function leadingClosingBraces(source: string): number {
  return source.match(/^}+/)?.[0].length ?? 0;
}

function parentLoopId(stack: readonly LoopContext[]): string | null {
  return lastValue(stack)?.id ?? null;
}

function summarize(nodes: CodeShapeNode[], lineCount: number): CodeShapeModel {
  const counts = nodes.reduce<Record<CodeShapeKind, number>>(
    (summary, node) => {
      summary[node.kind] += 1;
      return summary;
    },
    { loop: 0, condition: 0, return: 0 },
  );

  return {
    nodes,
    lineCount,
    maxDepth: Math.max(0, ...nodes.map((node) => node.depth)),
    counts,
  };
}

function syntaxKind(nodeName: string): CodeShapeKind | null {
  if (LOOP_NODE_NAMES.has(nodeName)) return 'loop';
  if (CONDITION_NODE_NAMES.has(nodeName)) return 'condition';
  if (RETURN_NODE_NAMES.has(nodeName)) return 'return';
  return null;
}

function buildSyntaxShapeModel(code: string, language: string): CodeShapeModel | null {
  const extension = languageExtension(language);
  if (!extension) return null;

  try {
    const state = EditorState.create({ doc: code, extensions: [extension] });
    const nodes: CodeShapeNode[] = [];
    const loopFrames: CodeShapeNode[][] = [[]];
    const conditionFrames: CodeShapeNode[][] = [[]];
    const scopeFrames = ['root'];
    const nodeRanges = new Map<string, { from: number; to: number }>();
    let scopeCount = 0;
    const tree = ensureSyntaxTree(state, state.doc.length, 100);
    if (!tree) return null;

    tree.iterate({
      enter: (syntaxNode) => {
        if (FUNCTION_SCOPE_NODE_NAMES.has(syntaxNode.name)) {
          loopFrames.push([]);
          conditionFrames.push([]);
          scopeFrames.push(`scope-${syntaxNode.from}-${scopeCount++}`);
          return;
        }
        const kind = syntaxKind(syntaxNode.name);
        if (!kind) return;
        const loopStack = lastValue(loopFrames) ?? [];
        const conditionStack = lastValue(conditionFrames) ?? [];
        const line = state.doc.lineAt(syntaxNode.from);
        const source =
          state.sliceDoc(syntaxNode.from, Math.min(syntaxNode.to, line.to)).trim() ||
          line.text.trim();
        const node: CodeShapeNode = {
          id: `${kind}-${line.number}-${nodes.length}`,
          kind,
          line: line.number,
          depth: kind === 'loop' ? loopStack.length + 1 : Math.max(1, loopStack.length),
          label: compactLabel(source, kind),
          source,
          parentLoopId: lastValue(loopStack)?.id ?? null,
          parentConditionId: lastValue(conditionStack)?.id ?? null,
          scopeId: lastValue(scopeFrames) ?? 'root',
        };
        nodes.push(node);
        nodeRanges.set(node.id, { from: syntaxNode.from, to: syntaxNode.to });
        if (kind === 'loop') loopStack.push(node);
        if (kind === 'condition') conditionStack.push(node);
      },
      leave: (syntaxNode) => {
        if (FUNCTION_SCOPE_NODE_NAMES.has(syntaxNode.name)) {
          loopFrames.pop();
          conditionFrames.pop();
          scopeFrames.pop();
          return;
        }
        if (CONDITION_NODE_NAMES.has(syntaxNode.name)) lastValue(conditionFrames)?.pop();
        if (LOOP_NODE_NAMES.has(syntaxNode.name)) lastValue(loopFrames)?.pop();
      },
    });

    for (const node of nodes) {
      if (node.kind !== 'return' || node.parentConditionId) continue;
      const returnRange = nodeRanges.get(node.id);
      const inlineCondition = nodes
        .filter((candidate) => {
          if (
            candidate.kind !== 'condition' ||
            candidate.line !== node.line ||
            candidate.parentLoopId !== node.parentLoopId ||
            candidate.scopeId !== node.scopeId
          ) {
            return false;
          }
          const conditionRange = nodeRanges.get(candidate.id);
          if (!returnRange || !conditionRange) return false;
          return conditionRange.from >= returnRange.from && conditionRange.to <= returnRange.to;
        })
        .sort((a, b) => {
          const aRange = nodeRanges.get(a.id)!;
          const bRange = nodeRanges.get(b.id)!;
          return aRange.from - bRange.from || bRange.to - aRange.to;
        })[0];
      if (inlineCondition) node.parentConditionId = inlineCondition.id;
    }

    const kindOrder: Record<CodeShapeKind, number> = { loop: 0, condition: 1, return: 2 };
    nodes.sort((a, b) => a.line - b.line || kindOrder[a.kind] - kindOrder[b.kind]);
    return summarize(nodes, state.doc.lines);
  } catch {
    return null;
  }
}

function buildFallbackShapeModel(code: string): CodeShapeModel {
  const lines = code.split(/\r?\n/);
  const usesBraces = lines.some((line) => /[{}]/.test(executableSource(line)));
  const nodes: CodeShapeNode[] = [];
  const loopStack: LoopContext[] = [];
  let braceDepth = 0;

  const appendNode = (
    kind: CodeShapeKind,
    line: number,
    source: string,
    depth: number,
    parentId: string | null,
    parentConditionId: string | null = null,
  ): CodeShapeNode => {
    const node: CodeShapeNode = {
      id: `${kind}-${line}-${nodes.length}`,
      kind,
      line,
      depth,
      label: compactLabel(source, kind),
      source,
      parentLoopId: parentId,
      parentConditionId,
      scopeId: 'root',
    };
    nodes.push(node);
    return node;
  };

  lines.forEach((rawLine, index) => {
    const source = executableSource(rawLine);
    if (!source) return;

    const indent = indentationOf(rawLine);
    if (usesBraces) {
      const closingBraces = leadingClosingBraces(source);
      braceDepth = Math.max(0, braceDepth - closingBraces);
      while (
        loopStack.length > 0 &&
        (lastValue(loopStack)?.bodyBraceDepth ?? Number.POSITIVE_INFINITY) > braceDepth
      ) {
        loopStack.pop();
      }
    } else {
      while (loopStack.length > 0 && indent <= (lastValue(loopStack)?.indent ?? -1)) {
        loopStack.pop();
      }
    }

    const lineNumber = index + 1;
    const loopMatch = source.match(LOOP_PATTERN);
    if (loopMatch) {
      const parentId = parentLoopId(loopStack);
      const loopNode = appendNode('loop', lineNumber, source, loopStack.length + 1, parentId);
      const openingBraces = countCharacter(source, '{');
      if (!usesBraces || openingBraces > 0) {
        loopStack.push({
          id: loopNode.id,
          indent,
          bodyBraceDepth: braceDepth + Math.max(1, openingBraces),
        });
      }
    }

    const conditionNode = CONDITION_PATTERN.test(source)
      ? appendNode(
          'condition',
          lineNumber,
          source,
          Math.max(1, loopStack.length),
          parentLoopId(loopStack),
        )
      : null;

    if (RETURN_PATTERN.test(source)) {
      appendNode(
        'return',
        lineNumber,
        source,
        Math.max(1, loopStack.length),
        parentLoopId(loopStack),
        conditionNode?.id ?? null,
      );
    }

    if (usesBraces) {
      const openingBraces = countCharacter(source, '{');
      const remainingClosingBraces = Math.max(
        0,
        countCharacter(source, '}') - leadingClosingBraces(source),
      );
      braceDepth = Math.max(0, braceDepth + openingBraces - remainingClosingBraces);
    }
  });

  return summarize(nodes, lines.length);
}

export function buildCodeShapeModel(code: string, language = ''): CodeShapeModel {
  return buildSyntaxShapeModel(code, language) ?? buildFallbackShapeModel(code);
}
