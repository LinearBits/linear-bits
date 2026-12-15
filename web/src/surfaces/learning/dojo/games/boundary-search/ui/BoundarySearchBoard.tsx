import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import {
  dojoColumnBudget,
  dojoGridChromePxTight,
} from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { LAW_INFO, expectedTerm, faceOf, lampAt, mid, payloadOf } from '../engine/verge';
import { keyLabel, useBoundarySearchBoard } from '../BoundarySearchGameProvider';

export const BoundarySearchBoard = memo(function BoundarySearchBoard() {
  const { level, state, firstTrue, lamp, empty, complete } = useBoundarySearchBoard();
  const info = LAW_INFO[level.law];
  const n = level.cards.length;
  const midIndex = empty ? -1 : mid(state.lo, state.hi);
  // Budget the column off the stage, never off the viewport: a 24-card
  // generated row on a phone has to shrink its cards, lamps and markers
  // together or they overlap. Chrome is the 0.2rem gaps plus the row's own
  // padding and border. The cap only ever binds when there is spare room, so
  // it is set at the row-board family's low end rather than at the width the
  // longest row happens to need.
  const cellSize = dojoColumnBudget(n, dojoGridChromePxTight(n, 4, 20), 3.4);
  const cardFont = `calc(${cellSize} * 0.42)`;
  const lampSize = `calc(${cellSize} * 0.5)`;
  const markSize = `calc(${cellSize} * 0.55)`;
  const smallFont = `calc(${cellSize} * 0.3)`;

  return (
    <div
      data-dojo-shake
      className="verge-board"
      role="group"
      aria-label="A sorted row of face-down cards with a lamp rule"
    >
      <p className="verge-board__head">
        <span className="verge-board__rule">
          {info.end} card with {info.rule}
        </span>
        <span className="verge-board__key">{keyLabel(level)}</span>
        {level.law === 'apGap' ? (
          <span className="verge-board__ask">a[0] = {level.cards[0]}</span>
        ) : null}
        <span className="verge-board__ask">
          {complete
            ? state.verdict === 'emit'
              ? `boundary at index ${state.candidate}`
              : (info.noneMeaning ?? 'no boundary')
            : empty
              ? 'range empty — verdict time'
              : state.flipped !== null
                ? `card ${state.flipped} is ${lamp ? 'lit' : 'dark'}`
                : `range ${state.lo}..${state.hi}`}
        </span>
      </p>

      <div
        className="verge-board__row"
        role="list"
        aria-label={`Row of ${n} sorted cards`}
        style={{ gridTemplateColumns: `repeat(${n}, ${cellSize})`, justifyContent: 'center' }}
      >
        {level.cards.map((_, index) => {
          const revealed = state.revealed.includes(index);
          const inRange = !empty && index >= state.lo && index <= state.hi;
          const flipped = state.flipped === index;
          const inSlot = state.candidate === index;
          const lit = revealed ? lampAt(level, index) : null;
          const won = complete && state.verdict === 'emit' && inSlot;
          return (
            <div key={index} role="listitem" className="verge-board__cell">
              <span
                className={cn(
                  'verge-card',
                  revealed && 'verge-card--up',
                  !inRange && !won && 'verge-card--out',
                  flipped && 'verge-card--flipped',
                  inSlot && 'verge-card--slot',
                  won && 'verge-card--won',
                )}
                aria-label={`card ${index}${revealed ? `, ${faceOf(level, index)}` : ', face down'}${inRange ? '' : ', ruled out'}${flipped ? ', flipped middle' : ''}${inSlot ? ', in the slot' : ''}`}
                style={{ fontSize: cardFont }}
              >
                {revealed ? faceOf(level, index) : '?'}
              </span>
              {level.law === 'apGap' && revealed ? (
                <span className="verge-board__expect" aria-hidden style={{ fontSize: smallFont }}>
                  ≟{expectedTerm(level, index)}
                </span>
              ) : null}
              {level.law === 'atMost' && revealed ? (
                <span className="verge-board__expect" aria-hidden style={{ fontSize: smallFont }}>
                  →{level.values?.[index] ?? 0}
                </span>
              ) : null}
              {level.law === 'atLeast' && revealed ? (
                <span className="verge-board__expect" aria-hidden style={{ fontSize: smallFont }}>
                  #{payloadOf(level, index)}
                </span>
              ) : null}
              <span
                className={cn(
                  'verge-lamp',
                  lit === true && 'verge-lamp--lit',
                  lit === false && 'verge-lamp--dark',
                )}
                aria-label={lit === null ? undefined : lit ? 'lamp lit: true' : 'lamp dark: false'}
                style={{ height: lampSize, minWidth: lampSize, fontSize: smallFont }}
              >
                {lit === null ? '' : lit ? 'T' : 'F'}
              </span>
              <span
                className="verge-board__mark"
                aria-hidden
                style={{ fontSize: smallFont, height: markSize, lineHeight: markSize }}
              >
                {index === midIndex && !complete
                  ? 'mid'
                  : index === state.lo && inRange
                    ? 'lo'
                    : index === state.hi && inRange
                      ? 'hi'
                      : ''}
              </span>
            </div>
          );
        })}
      </div>

      <div className="verge-board__foot">
        <span className="verge-board__foot-label">
          slot · {firstTrue ? 'best lit so far, hunting left' : 'best lit so far, hunting right'}
        </span>
        <span className={cn('verge-slot', state.candidate !== null && 'verge-slot--filled')}>
          {state.candidate === null
            ? 'empty'
            : `${faceOf(level, state.candidate)} → ${info.payloadName} ${payloadOf(level, state.candidate)}`}
        </span>
        {complete ? (
          <span className="verge-board__verdict">
            {state.verdict === 'emit'
              ? `emitted ${payloadOf(level, state.candidate!)}`
              : (info.noneMeaning ?? 'no boundary')}
          </span>
        ) : null}
      </div>
    </div>
  );
});
