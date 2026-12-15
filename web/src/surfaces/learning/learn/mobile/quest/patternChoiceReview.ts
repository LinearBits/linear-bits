import type { PatternQuestChoice, PatternQuestQuestion } from '@/content/patternQuests/types';

export function patternPromptCue(question: PatternQuestQuestion): string {
  return question.highlights[0]?.trim() || 'problem constraint';
}

function correctChoice(question: PatternQuestQuestion): PatternQuestChoice | undefined {
  return question.choices.find((choice) => choice.correct);
}

function mismatchFor(choice: PatternQuestChoice): string {
  const label = choice.label.toLowerCase();
  if (/naive|recompute|every pair|all perm|all subset/.test(label)) {
    return 'It repeats work and misses the intended complexity.';
  }
  if (/sort/.test(label)) return 'Sorting changes order or adds work the prompt does not allow.';
  if (/only|from ends/.test(label)) {
    return 'That restriction loses valid candidates in this input shape.';
  }

  const mismatch: Record<PatternQuestChoice['icon'], string> = {
    bfs: 'Level-order traversal does not maintain the required value invariant.',
    dfs: 'Depth-first exploration does not provide the ordering or state guarantee needed here.',
    'binary-search': 'Binary search needs a monotonic decision or sorted search space.',
    'two-pointers': 'Two pointers need an ordering or boundary invariant that is absent here.',
    'sliding-window': 'A window works only when moving a boundary changes validity predictably.',
    sorting: 'Ordering the data does not preserve the required original positions or constraint.',
    dp: 'Dynamic programming adds states without resolving the key structural cue.',
    greedy: 'The locally best move is not proven safe for this prompt.',
    backtracking: 'Enumerating choices is unnecessary and grows too quickly.',
    'union-find':
      'Disjoint-set connectivity cannot preserve the ordering or path detail required here.',
    heap: 'A heap exposes one extreme but not the relationship this question asks for.',
    stack: 'LIFO order does not match the required access pattern.',
    queue: 'FIFO order alone does not preserve the needed invariant.',
    'hash-map': 'A lookup table alone does not encode the ordering or boundary constraint.',
    trie: 'Prefix-tree traversal does not model the value or ordering relationship in this prompt.',
    tree: 'A tree structure adds hierarchy without preserving the prompt’s decisive invariant.',
    bitmask: 'Encoding state as bits does not remove the missing ordering or transition guarantee.',
    'prefix-sum': 'Prefix aggregation cannot update the required changing state by itself.',
    math: 'A direct formula does not capture the state changes or structure required here.',
    intervals: 'Interval overlap logic does not match this problem shape.',
    topo: 'Topological order only applies when dependency direction forms a DAG.',
    dijkstra: 'Weighted shortest-path relaxation does not model this prompt’s target relationship.',
    combo: 'Combining techniques adds work without establishing the required invariant.',
    recursion:
      'A smaller recursive subproblem does not expose the ordering or lookup guarantee needed here.',
    'linked-list':
      'Pointer rewiring does not represent the data shape or access rule in this prompt.',
    matrix: 'Grid traversal adds dimensions that are not part of this problem.',
    stream:
      'One-pass streaming state cannot recover the relationship this prompt requires by itself.',
  };
  return mismatch[choice.icon];
}

export function patternChoiceRationale(
  question: PatternQuestQuestion,
  choice: PatternQuestChoice,
): string {
  if (choice.correct) return question.explain;
  const correct = correctChoice(question)?.label ?? 'the correct pattern';
  return `${mismatchFor(choice)} The cue “${patternPromptCue(question)}” points to ${correct}.`;
}
