import { useId, useState } from 'react';
import { ArrowRightIcon, ChevronDownIcon, ChevronLeftIcon, RotateCcwIcon } from 'lucide-react';
import './binary-search-lesson.css';

const values = [2, 5, 8, 12, 16, 23, 31, 38, 44];
const targets = [8, 19, 23, 44];

function traceSearch(target: number) {
  const steps = [];
  let low = 0;
  let high = values.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const value = values[mid]!;
    steps.push({ low, high, mid, value });
    if (target === value) return steps;
    if (target < value) high = mid - 1;
    else low = mid + 1;
  }
  steps.push({ low, high, mid: -1, value: null });
  return steps;
}

export function BinarySearchLesson({ onPractice }: { onPractice: () => void }) {
  const [target, setTarget] = useState(23);
  const [index, setIndex] = useState(0);
  const selectId = useId();
  const steps = traceSearch(target);
  const { low, high, mid, value } = steps[index]!;
  const finished = index === steps.length - 1;
  const found = value === target;
  const markers = new Map<number, string>();
  if (!finished) {
    markers.set(low, 'low');
    markers.set(high, 'high');
  }
  if (value !== null) markers.set(mid, found ? 'found' : 'mid');

  let comparison: string;
  let hint: string;
  let feedbackTone: 'search' | 'found' | 'miss' = 'search';
  if (value === null) {
    comparison = 'low > high';
    hint = `No candidates remain. ${target} is absent, so return −1.`;
    feedbackTone = 'miss';
  } else if (value === target) {
    comparison = `${value} = ${target}`;
    hint = `Found ${target} at index ${mid} in ${index + 1} comparisons.`;
    feedbackTone = 'found';
  } else if (value < target) {
    comparison = `${value} < ${target}`;
    hint = `Search to the right. Move low to ${mid + 1}.`;
  } else {
    comparison = `${value} > ${target}`;
    hint = `Search to the left. Move high to ${mid - 1}.`;
  }

  return (
    <section
      className="search-lesson"
      aria-labelledby="binary-lesson-title"
      data-tone={feedbackTone}
    >
      <div className="search-lesson__intro">
        <header className="search-lesson__head">
          <h2 id="binary-lesson-title">Binary search</h2>
          <label className="search-lesson__target" htmlFor={selectId}>
            <span>Target</span>
            <span className="search-lesson__select-wrap">
              <select
                id={selectId}
                name="binary-search-target"
                aria-label="Target value"
                value={target}
                onChange={(e) => {
                  setTarget(Number(e.target.value));
                  setIndex(0);
                }}
              >
                {targets.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <ChevronDownIcon size={14} aria-hidden="true" />
            </span>
          </label>
        </header>
        <p className="search-lesson__subtitle">
          Compare the target with the middle value of a sorted array to rule out half the range.
        </p>
      </div>

      <div className="search-lesson__canvas">
        <ol className="search-lesson__array" aria-label="Sorted array">
          {values.map((n, i) => {
            const pointer = markers.get(i);
            const inRange = !finished && i >= low && i <= high;
            const state = i === mid ? (found ? 'found' : 'mid') : inRange ? 'in' : 'out';
            return (
              <li
                key={n}
                data-state={state}
                data-range-start={inRange && i === low ? 'true' : undefined}
                data-range-end={inRange && i === high ? 'true' : undefined}
              >
                <span className="search-lesson__index">
                  <span className="sr-only">Index </span>
                  {i}
                </span>
                <strong>{n}</strong>
                {pointer && (
                  <span className="search-lesson__pointer" data-pointer={pointer}>
                    {pointer}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="search-lesson__feedback" role="status" data-tone={feedbackTone}>
        <code>{comparison}</code>
        <span>{hint}</span>
      </div>

      <footer className="search-lesson__foot">
        <div className="search-lesson__progress">
          <span>
            Step {index + 1} of {steps.length}
          </span>
          <div className="search-lesson__steps" aria-hidden="true">
            {steps.map((step, i) => (
              <i key={step.mid} data-current={i <= index} />
            ))}
          </div>
        </div>
        <div className="search-lesson__controls">
          <button
            tabIndex={0}
            type="button"
            className="search-lesson__icon-btn"
            aria-label="Previous step"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            <ChevronLeftIcon aria-hidden="true" size={16} />
          </button>
          {finished && (
            <button
              tabIndex={0}
              type="button"
              className="search-lesson__icon-btn"
              aria-label="Restart lesson"
              onClick={() => setIndex(0)}
            >
              <RotateCcwIcon aria-hidden="true" size={15} />
            </button>
          )}
          <button
            tabIndex={0}
            type="button"
            className="search-lesson__next"
            onClick={finished ? onPractice : () => setIndex(index + 1)}
          >
            {finished ? 'Practice' : 'Next step'}
            <ArrowRightIcon aria-hidden="true" size={15} />
          </button>
        </div>
      </footer>
    </section>
  );
}
