import { useState } from 'react';
import { ArrowRight, BookOpen, ChevronDown, ChevronLeft, RotateCcw } from 'lucide-react';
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
  const steps = traceSearch(target);
  const { low, high, mid, value } = steps[index]!;
  const finished = index === steps.length - 1;
  const markers = new Map<number, string>();
  if (!finished) {
    markers.set(low, 'low');
    markers.set(high, 'high');
  }
  if (value !== null) markers.set(mid, finished ? 'found' : 'mid');

  let comparison: string;
  let hint: string;
  if (value === null) {
    comparison = 'low > high';
    hint = `No candidates remain. ${target} is absent, so return −1.`;
  } else if (value === target) {
    comparison = `${value} = ${target}`;
    hint = `Found ${target} at index ${mid} in ${index + 1} comparisons.`;
  } else if (value < target) {
    comparison = `${value} < ${target}`;
    hint = `Search to the right. Move low to ${mid + 1}.`;
  } else {
    comparison = `${value} > ${target}`;
    hint = `Search to the left. Move high to ${mid - 1}.`;
  }

  return (
    <section className="search-lesson" aria-labelledby="binary-lesson-title">
      <header>
        <div>
          <div className="search-lesson__kind">
            <BookOpen size={15} aria-hidden="true" /> Interactive lesson
          </div>
          <h2 id="binary-lesson-title">Binary search</h2>
        </div>
        <label className="search-lesson__target">
          Target
          <select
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
          <ChevronDown size={15} aria-hidden="true" />
        </label>
      </header>
      <p>Compare the target with the middle value of a sorted array to rule out half the range.</p>

      <ol className="search-lesson__array" aria-label="Sorted array">
        {values.map((n, i) => {
          const pointer = markers.get(i);
          const state = i === mid ? 'mid' : finished || i < low || i > high ? 'out' : 'in';
          return (
            <li key={n} data-state={state}>
              <span className="sr-only">Index </span>
              {i}
              <strong>{n}</strong>
              {pointer && <span className="search-lesson__pointer">{pointer}</span>}
            </li>
          );
        })}
      </ol>

      <div className="search-lesson__feedback" role="status">
        <code>{comparison}</code> {hint}
      </div>
      <footer>
        <span>
          Step {index + 1} of {steps.length}
        </span>
        <div className="search-lesson__steps" aria-hidden="true">
          {steps.map((step, i) => (
            <i key={step.mid} data-current={i <= index} />
          ))}
        </div>
        <button
          type="button"
          aria-label="Previous step"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          <ChevronLeft aria-hidden="true" size={16} />
        </button>
        {finished && (
          <button type="button" aria-label="Restart lesson" onClick={() => setIndex(0)}>
            <RotateCcw aria-hidden="true" size={15} />
          </button>
        )}
        <button
          type="button"
          className="search-lesson__next"
          onClick={finished ? onPractice : () => setIndex(index + 1)}
        >
          {finished ? 'Practice' : 'Next step'} <ArrowRight aria-hidden="true" size={15} />
        </button>
      </footer>
    </section>
  );
}
