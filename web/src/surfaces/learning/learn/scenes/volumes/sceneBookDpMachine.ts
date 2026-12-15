import { requireDpProblem } from '../problems/sceneDpProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const COOLDOWN_MOTIFS = [
  'named-modes',
  'mode-carry',
  'forbidden-transition',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const YESTERDAY_ONLY_MOTIFS = [
  ...COOLDOWN_MOTIFS,
  'rolling-cells',
] as const satisfies readonly SceneMotifId[];

const RUNG_MOTIFS = [
  ...YESTERDAY_ONLY_MOTIFS,
  'sealed-cell',
] as const satisfies readonly SceneMotifId[];

const LEDGER_MOTIFS = [
  ...COOLDOWN_MOTIFS,
  'seed-cells',
  'unreachable-sentinel',
] as const satisfies readonly SceneMotifId[];

/**
 * The state machine family: when today changes what tomorrow is allowed to do,
 * the table stops being one number per position and becomes one number per
 * named mode. Worked on prices = 1 · 2 · 3 · 0 · 2, whose day-by-day ledger is
 *   hold  -1  -1  -1   1   1
 *   sold  -∞   1   2  -1   3
 *   rest   0   0   1   2   2
 * so the best profit per day is 0 1 2 2 3 and the answer is 3.
 *
 * `modes` draws a return arrow between neighbouring rooms whether or not the
 * transition is legal, so the rooms are ordered rest · hold · sold to put the
 * two legal moves (buy, sell) on the labelled forward arrows, and the band
 * names the barred sold → hold door the renderer still draws.
 */
export const DP_MACHINE_SCENE_ENTRIES = [
  {
    problem: requireDpProblem('stock-with-cooldown'),
    eyebrow: 'Selling locks tomorrow',
    method: 'Three modes · carry yesterday forward',
    accent: 'ice',
    requiredMotifIds: COOLDOWN_MOTIFS,
    samples: [
      {
        id: 'cooldown-locked-buy-door',
        title: 'Locked Buy Door',
        trigger: 'A sale bars tomorrow’s buy door',
        story:
          'Three named rooms — rest, hold, sold — each keep one best total so far, and only yesterday’s mode row is carried forward into today; the door from sold into hold stays barred, so today’s buy must spend from rest’s earlier total instead.',
        art: drawn({
          archetype: 'modes',
          caption: 'yesterday’s three rooms',
          // Yesterday is day 3 of prices 1 2 3 0 2: rest 1, hold -1, sold 2.
          // Every arrow then computes today (price 0) from a room on show:
          // hold = rest − 0 = 1, sold = hold + 0 = -1, rest = max(1, 2) = 2.
          values: [1, -1, 2],
          labels: ['rest', 'hold', 'sold'],
          secondaryLabels: ['buy − price', 'sell + price'],
          marks: [0],
          focus: 1,
          band: { label: 'sold → hold stays barred' },
          note: 'today price 0',
        }),
        motifIds: YESTERDAY_ONLY_MOTIFS,
      },
      {
        id: 'cooldown-profit-rungs',
        title: 'Daily Profit Rungs',
        trigger: 'Each rung reads yesterday only',
        story:
          'Five rungs rise a day apart, each sealed once with the best profit yet and never rewritten; today’s rung is built from yesterday’s mode row alone — the three named rooms rolled forward one day — while the barred sold → hold door makes a buy wait for an earlier rested total.',
        art: drawn({
          archetype: 'ladder',
          caption: 'profit rung per day',
          // Rung d = max(sold, rest) on day d, so rung 4 = max(3, 2) = 3.
          values: [0, 1, 2, 2, 3],
          marks: [0, 1, 2, 3],
          secondaryMarks: [3],
          focus: 4,
          cursors: [
            { at: 3, label: 'yesterday', tone: 'read', step: 0 },
            { at: 4, label: 'today', tone: 'left' },
          ],
          band: { label: 'each rung reads yesterday' },
          note: 'prices 1 2 3 0 2',
        }),
        motifIds: RUNG_MOTIFS,
      },
      {
        id: 'cooldown-three-row-ledger',
        title: 'Three-Row Ledger',
        trigger: 'Read the answer from the last column',
        story:
          'Fifteen cells stand three rows deep — hold, sold, rest — opened by seed cells stamped before any filling, among them the sold row’s infinity sentinel for a day that cannot have sold yet; today’s sold cell adds the price to yesterday’s hold cell, so the final column’s answer is whichever of sold and rest ends larger.',
        art: drawn({
          archetype: 'grid',
          caption: 'ledger of three modes',
          // Row-major over prices 1 · 2 · 3 · 0 · 2:
          //   hold  -1  -1  -1   1   1
          //   sold  -∞   1   2  -1   3
          //   rest   0   0   1   2   2
          // -99 is the unreachable sold seed; its label prints -∞.
          // focus 9 = sold on day 4 = hold on day 3 (index 3) + price 2 = 3.
          values: [-1, -1, -1, 1, 1, -99, 1, 2, -1, 3, 0, 0, 1, 2, 2],
          labels: ['-1', '-1', '-1', '1', '1', '-∞', '1', '2', '-1', '3', '0', '0', '1', '2', '2'],
          columns: 5,
          marks: [0, 1, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13],
          secondaryMarks: [3],
          focus: 9,
          band: { label: 'answer = max(sold, rest)' },
          note: 'rows: hold sold rest',
        }),
        motifIds: LEDGER_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
