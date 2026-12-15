import { memo, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import {
  firstSlot,
  isOperator,
  phaseOf,
  scanIndex,
  scansRightToLeft,
  secondSlot,
} from '../engine/postfix';
import { usePostfixBoard } from '../PostfixGameProvider';

const MODE_LABEL = {
  evaluate: 'evaluate',
  tree: 'build the tree',
  prefix: 'prefix → postfix',
} as const;

/** What a reduce produces in each mode, so the prompt names the real thing. */
const RESULT_NAME = { evaluate: 'result', tree: 'node', prefix: 'string' } as const;

const SLOT_KEY = { left: 'l', right: 'r' } as const;

export const PostfixBoard = memo(function PostfixBoard() {
  const { level, state, token, entry, complete } = usePostfixBoard();
  const backwards = scansRightToLeft(level.mode);
  const bench = state.bench;
  const phase = phaseOf(level, state);
  const first = firstSlot(level.mode);
  const second = secondSlot(level.mode);
  // A half-finished reduce already advanced the scan head, so while the bench
  // is open the live cell is the operator being reduced, not the next token.
  const head = complete
    ? -1
    : bench !== null
      ? scanIndex(level, state.scanned - 1)
      : token === null
        ? -1
        : scanIndex(level, state.scanned);
  const consumed = (index: number): boolean =>
    index !== head &&
    (backwards ? index > level.tokens.length - 1 - state.scanned : index < state.scanned);
  const benchSum = bench
    ? `${bench.left?.label ?? '?'} ${bench.op} ${bench.right?.label ?? '?'}`
    : '';
  const prompt: ReactNode =
    phase === 'push' ? (
      <>
        incoming <strong>{token}</strong> · push it (p)
      </>
    ) : phase === 'first' ? (
      <>
        incoming <strong>{token}</strong> · it pops two operands — which slot does the top take?
      </>
    ) : phase === 'second' ? (
      <>
        <strong>{bench?.op}</strong> · its {second} operand is on top now ({SLOT_KEY[second]})
      </>
    ) : phase === 'type' ? (
      <>
        <strong>{benchSum}</strong> · type the result and ↵
      </>
    ) : phase === 'reduce' ? (
      <>
        <strong>{benchSum}</strong> · ↵ pushes the {RESULT_NAME[level.mode]}
      </>
    ) : phase === 'answer' ? (
      <>tape spent · hand back the answer (a)</>
    ) : (
      <>answer handed back</>
    );
  const nextSlot = bench === null ? first : bench.pops === 1 ? second : null;
  const stackTopDown = [...state.stack].reverse();

  return (
    <div
      data-dojo-shake
      className="postfix-board"
      role="group"
      aria-label="Expression tape, the operator bench and the value stack"
    >
      <p className="postfix-board__head">
        <span className="postfix-board__mode">{MODE_LABEL[level.mode]}</span>
        <span className="postfix-board__scan">
          {backwards ? '◀ scan right to left' : 'scan left to right ▶'}
        </span>
        <span className="postfix-board__incoming">{prompt}</span>
      </p>

      <div className="postfix-board__tape" role="list" aria-label="Expression tape">
        {level.tokens.map((item, index) => {
          const live = index === head;
          const spent = consumed(index);
          return (
            <span
              key={index}
              role="listitem"
              className={cn(
                'postfix-token',
                isOperator(item) && 'postfix-token--operator',
                spent && 'postfix-token--consumed',
                live && 'postfix-token--live',
                !spent && !live && 'postfix-token--pending',
              )}
              aria-label={`${item}${live ? ', under the scan head' : spent ? ', consumed' : ''}`}
            >
              {item}
            </span>
          );
        })}
      </div>

      <div className="postfix-board__work">
        <section className="postfix-board__bench" aria-label="Operator bench">
          <p className="postfix-board__label">bench · r binds right, l binds left</p>
          {bench === null ? (
            <p className="postfix-board__empty">
              {complete ? 'every operator reduced' : 'no operator on the bench'}
            </p>
          ) : (
            <div className="postfix-board__bench-row">
              <span
                className={cn(
                  'postfix-slot',
                  bench.left && 'postfix-slot--filled',
                  nextSlot === 'left' && 'postfix-slot--next',
                )}
                aria-label={`left operand${bench.left ? `: ${bench.left.label}` : ', empty'}`}
              >
                <span className="postfix-slot__tag">L</span>
                {bench.left ? bench.left.label : '?'}
              </span>
              <span className="postfix-board__op" aria-label={`operator ${bench.op}`}>
                {bench.op}
              </span>
              <span
                className={cn(
                  'postfix-slot',
                  bench.right && 'postfix-slot--filled',
                  nextSlot === 'right' && 'postfix-slot--next',
                )}
                aria-label={`right operand${bench.right ? `: ${bench.right.label}` : ', empty'}`}
              >
                <span className="postfix-slot__tag">R</span>
                {bench.right ? bench.right.label : '?'}
              </span>
            </div>
          )}
          {level.mode === 'evaluate' ? (
            <p className="postfix-board__entry" aria-label="Typed result">
              <span className="postfix-board__entry-eq">=</span>
              <span
                className={cn(
                  'postfix-board__entry-value',
                  entry === '' && 'postfix-board__entry-value--empty',
                )}
              >
                {entry === '' ? (bench?.pops === 2 ? 'type it' : '…') : entry}
              </span>
              {bench?.pops === 2 ? <span className="postfix-board__caret" aria-hidden /> : null}
            </p>
          ) : null}
        </section>

        <section className="postfix-board__stack" aria-label="Value stack, top first">
          <p className="postfix-board__label">stack · top first</p>
          <div className="postfix-board__stack-body" role="list">
            {stackTopDown.length === 0 ? (
              <p className="postfix-board__empty">empty</p>
            ) : (
              stackTopDown.map((item, index) => (
                <span
                  key={stackTopDown.length - index}
                  role="listitem"
                  className={cn(
                    'postfix-item',
                    index === 0 && 'postfix-item--top',
                    complete && 'postfix-item--answer',
                    item.op !== undefined && 'postfix-item--reduced',
                  )}
                  aria-label={`${item.label}${index === 0 ? ', top' : ''}`}
                >
                  {item.label}
                  {index === 0 && !complete ? <span className="postfix-item__tag">top</span> : null}
                  {complete ? <span className="postfix-item__tag">answer</span> : null}
                </span>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
});
