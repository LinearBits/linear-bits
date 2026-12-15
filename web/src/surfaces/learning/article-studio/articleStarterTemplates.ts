import { articleBlocksToDoc } from './articleDocFormat';
import { createDefaultSceneStop, createStarterArticleDraft } from './articleDrafts';
import type { Article, ArticleBlock } from './types';

export interface ArticleEditorialTemplate {
  readonly id: 'deep-dive-mechanism' | 'algorithm-walkthrough' | 'research-mental-model';
  readonly label: string;
  readonly summary: string;
}

export const ARTICLE_EDITORIAL_TEMPLATES: readonly ArticleEditorialTemplate[] = [
  {
    id: 'deep-dive-mechanism',
    label: 'Deep-Dive Mechanism',
    summary: 'Unpack how a system or cognitive mechanism works through linked causal rooms.',
  },
  {
    id: 'algorithm-walkthrough',
    label: 'Algorithm Walkthrough',
    summary: 'Contrast naive failure against the structural invariant that makes O(n) hold.',
  },
  {
    id: 'research-mental-model',
    label: 'Research & Mental Model',
    summary: 'Translate empirical papers into a durable engineering mental model and recall test.',
  },
];

export function createEditorialTemplateArticle(
  templateId: ArticleEditorialTemplate['id'],
): Article {
  if (templateId === 'algorithm-walkthrough') {
    const stop1 = createDefaultSceneStop(1, 'Where the naive scan breaks');
    const stop2 = {
      ...createDefaultSceneStop(2, 'The invariant gate'),
      connection: 'Hands the maintained window invariant forward to the complexity synthesis.',
    };
    const blocks: ArticleBlock[] = [
      {
        kind: 'callout',
        tone: 'key',
        title: 'The invariant in one sentence',
        id: 'callout-key-1',
        paragraphs: [
          [
            {
              kind: 'text',
              text: 'Name the exact invariant the data structure preserves so each element enters and leaves at most once.',
            },
          ],
        ],
        items: [],
      },
      {
        kind: 'heading',
        level: 2,
        text: 'Where the naive scan breaks',
        id: 'where-the-naive-scan-breaks',
      },
      stop1,
      {
        kind: 'paragraph',
        spans: [
          {
            kind: 'text',
            text: 'Show the concrete input where rescanning repeats work we already paid for, then ask what single fact would let us skip the rescan.',
          },
        ],
      },
      { kind: 'heading', level: 2, text: 'The invariant gate', id: 'the-invariant-gate' },
      stop2,
      {
        kind: 'paragraph',
        spans: [
          {
            kind: 'text',
            text: 'Walk the pointer or monotonic boundary step by step, naming why discarded candidates can never win later.',
          },
        ],
      },
      {
        kind: 'callout',
        tone: 'try',
        title: 'Cold-recall trace',
        id: 'callout-try-1',
        paragraphs: [
          [
            {
              kind: 'text',
              text: 'Close the code and state the eviction rule and termination condition from the two rooms alone.',
            },
          ],
        ],
        items: [],
      },
    ];
    return createStarterArticleDraft({
      title: 'Untitled Algorithm Walkthrough',
      category: 'Algorithms & data structures',
      dek: 'From repeated work to a single structural invariant you can reconstruct under pressure.',
      question: 'Which invariant eliminates redundant rescans without missing a valid candidate?',
      bigIdea: 'Every linear-time upgrade comes from proving which states never need revisiting.',
      tags: ['algorithms', 'invariants', 'walkthrough'],
      doc: articleBlocksToDoc(blocks, [
        'Cormen, T. H., Leiserson, C. E., Rivest, R. L., & Stein, C. (2022). Introduction to Algorithms (4th ed.). MIT Press.',
      ]),
    });
  }

  if (templateId === 'research-mental-model') {
    const stop1 = createDefaultSceneStop(1, 'The empirical surprise');
    const stop2 = {
      ...createDefaultSceneStop(2, 'Boundary conditions in practice'),
      connection: 'Tests where the experimental effect holds and where it reverses.',
    };
    const blocks: ArticleBlock[] = [
      {
        kind: 'callout',
        tone: 'key',
        title: 'Bounded finding',
        id: 'callout-key-1',
        paragraphs: [
          [
            {
              kind: 'text',
              text: 'State what the primary study actually measured, the effect direction, and where the finding stops applying.',
            },
          ],
        ],
        items: [],
      },
      { kind: 'heading', level: 2, text: 'The empirical surprise', id: 'the-empirical-surprise' },
      stop1,
      {
        kind: 'paragraph',
        spans: [
          {
            kind: 'text',
            text: 'Contrast common intuition with the controlled experiment, distinguishing cue familiarity from genuine recall.',
          },
        ],
      },
      {
        kind: 'heading',
        level: 2,
        text: 'Boundary conditions in practice',
        id: 'boundary-conditions-in-practice',
      },
      stop2,
      {
        kind: 'paragraph',
        spans: [
          {
            kind: 'text',
            text: 'Translate the mechanism into an actionable mental model while naming the failure modes when misapplied.',
          },
        ],
      },
      {
        kind: 'callout',
        tone: 'summary',
        title: 'Mental model checklist',
        id: 'what-to-remember',
        paragraphs: [],
        items: [
          [
            {
              kind: 'text',
              text: 'Separate fluency right now from retrieval durability tomorrow.',
            },
          ],
        ],
      },
    ];
    return createStarterArticleDraft({
      title: 'Untitled Research & Mental Model',
      category: 'Memory science',
      dek: 'What primary research actually shows—and how to turn the evidence into a reliable mental model.',
      question: 'Why does intuitive fluency mislead us, and what retrieval rule holds up instead?',
      bigIdea:
        'Durable skill follows effortful generation under realistic cues, not smooth recognition.',
      tags: ['research', 'mental-models', 'retrieval'],
      doc: articleBlocksToDoc(blocks, [
        'Bjork, R. A., & Bjork, E. L. (2011). Making things hard on yourself, but in a good way: Creating desirable difficulties to enhance learning.',
      ]),
    });
  }

  const stop1 = createDefaultSceneStop(1, 'The visible symptom');
  const stop2 = {
    ...createDefaultSceneStop(2, 'Inside the causal bottleneck'),
    connection: 'Traces how the physical bottleneck governs throughput and failure recovery.',
  };
  const blocks: ArticleBlock[] = [
    {
      kind: 'callout',
      tone: 'key',
      title: 'Mechanism at a glance',
      id: 'callout-key-1',
      paragraphs: [
        [
          {
            kind: 'text',
            text: 'Summarize the causal chain in two sentences: what triggers the transition and what constraint bounds it.',
          },
        ],
      ],
      items: [],
    },
    { kind: 'heading', level: 2, text: 'The visible symptom', id: 'the-visible-symptom' },
    stop1,
    {
      kind: 'paragraph',
      spans: [
        {
          kind: 'text',
          text: 'Start with a concrete production or everyday puzzle that forces the reader to predict what happens next.',
        },
      ],
    },
    {
      kind: 'heading',
      level: 2,
      text: 'Inside the causal bottleneck',
      id: 'inside-the-causal-bottleneck',
    },
    stop2,
    {
      kind: 'paragraph',
      spans: [
        {
          kind: 'text',
          text: 'Open the black box: trace the state transition, its physical trade-off, and the observable evidence.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'try',
      title: 'Walk the mechanism cold',
      id: 'callout-try-1',
      paragraphs: [
        [
          {
            kind: 'text',
            text: 'Reconstruct the two-stop causal chain from memory and predict what breaks if the constraint doubles.',
          },
        ],
      ],
      items: [],
    },
  ];
  return createStarterArticleDraft({
    title: 'Untitled Deep-Dive Mechanism',
    category: 'Systems & mechanisms',
    dek: 'A first-principles trace from observable symptom to the underlying causal mechanism.',
    question: 'What hidden state transition explains the behavior we observe at the surface?',
    bigIdea:
      'Systems become predictable once you anchor each state transition to its conserved constraint.',
    tags: ['mechanisms', 'systems', 'first-principles'],
    doc: articleBlocksToDoc(blocks, [
      'Kleppmann, M. (2017). Designing Data-Intensive Applications. O’Reilly Media.',
    ]),
  });
}
