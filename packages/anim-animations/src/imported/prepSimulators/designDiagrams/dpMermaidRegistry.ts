import type { DesignMermaidSpec } from './mermaidTypes';

/**
 * Mermaid blueprints for the dynamic-programming library, keyed by imported
 * problem id. Every problem leads with its recurrence written as real math —
 * mermaid renders `$$…$$` labels through KaTeX into MathML, so the recurrence
 * reads like it would on a whiteboard, not like code.
 */
export const dpMermaids: Record<string, DesignMermaidSpec> = {
  'imp-58-climbing-stairs': {
    title: 'Climbing Stairs',
    pages: [
      {
        tab: 'Recurrence',
        caption:
          'Every staircase ends with a 1-step or a 2-step — so the counts one and two below are the only ingredients.',
        source: `flowchart TD
  base1["$$W(1) = 1$$"] -.-> rec
  base2["$$W(2) = 2$$"] -.-> rec
  a["$$W(n-1)$$ — arrive with a 1-step"] --> rec["$$W(n) = W(n-1) + W(n-2)$$"]
  b["$$W(n-2)$$ — arrive with a 2-step"] --> rec
  rec --> fib["$$W(n) = F_{n+1}\\;$$ — the Fibonacci sequence, shifted"]`,
      },
      {
        tab: 'Rolling pair',
        caption:
          'The whole DP table collapses to two variables sliding up the staircase — O(1) space.',
        source: `flowchart LR
  subgraph win["Sliding window at step $$i$$"]
    p["$$prev = W(i-2)$$"]
    c["$$cur = W(i-1)$$"]
  end
  p --> s["$$prev + cur$$"]
  c --> s
  s --> win2["$$(prev, cur) \\leftarrow (cur,\\; prev + cur)$$"]
  win2 --> done{"$$i = n\\;?$$"}
  done -- no --> win
  done -- yes --> out(["$$\\text{return } cur$$"])`,
      },
      {
        tab: 'n = 5 trace',
        caption: 'The pair climbs 1, 2 → 2, 3 → 3, 5 → 5, 8: eight ways up five stairs.',
        source: `sequenceDiagram
  autonumber
  participant P as prev
  participant C as cur
  Note over P,C: start with prev 1 and cur 2
  P->>C: step 3 — $$1+2=3$$
  Note over P,C: pair slides to 2 and 3
  P->>C: step 4 — $$2+3=5$$
  Note over P,C: pair slides to 3 and 5
  P->>C: step 5 — $$3+5=8$$
  Note over P,C: $$W(5)=8$$ — return 8`,
      },
    ],
  },
};
