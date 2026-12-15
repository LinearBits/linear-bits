import type { QuizQuestion } from '@linear-anim/runtime/core/types';

export type QuizState = {
  index: number;
  /** Single-select pick, or null before answering. */
  picked: number | null;
  /** Multi-select draft selections before submit. */
  pickedMulti: number[];
  /** True after a multi-select question has been submitted. */
  multiSubmitted: boolean;
  score: number;
  done: boolean;
  shuffleSeed: number;
};

export type QuizAction =
  | { type: 'PICK'; index: number; correct: boolean }
  | { type: 'TOGGLE_MULTI'; index: number }
  | { type: 'SUBMIT_MULTI'; correct: boolean }
  | { type: 'NEXT' }
  | { type: 'FINISH' }
  | { type: 'RESTART'; seed: number };

export function initialQuizState(): QuizState {
  return {
    index: 0,
    picked: null,
    pickedMulti: [],
    multiSubmitted: false,
    score: 0,
    done: false,
    shuffleSeed: 0,
  };
}

/** True when selected indices exactly match the correct choice set. */
export function multiSelectIsCorrect(q: QuizQuestion, selected: readonly number[]): boolean {
  const correct = new Set<number>();
  for (let i = 0; i < q.choices.length; i++) {
    if (q.choices[i]?.correct) correct.add(i);
  }
  if (correct.size === 0 || selected.length !== correct.size) return false;
  return selected.every((i) => correct.has(i));
}

export function quizReducer(state: QuizState, action: QuizAction, total: number): QuizState {
  const safeTotal = Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0;
  switch (action.type) {
    case 'PICK':
      if (state.picked !== null || state.done || state.multiSubmitted) return state;
      return {
        ...state,
        picked: action.index,
        score: action.correct ? state.score + 1 : state.score,
      };
    case 'TOGGLE_MULTI': {
      if (state.done || state.multiSubmitted || state.picked !== null) return state;
      const has = state.pickedMulti.includes(action.index);
      return {
        ...state,
        pickedMulti: has
          ? state.pickedMulti.filter((i) => i !== action.index)
          : [...state.pickedMulti, action.index].sort((a, b) => a - b),
      };
    }
    case 'SUBMIT_MULTI':
      if (state.done || state.multiSubmitted || state.pickedMulti.length === 0) return state;
      return {
        ...state,
        multiSubmitted: true,
        score: action.correct ? state.score + 1 : state.score,
      };
    case 'NEXT':
      if (state.index >= safeTotal - 1) {
        return { ...state, done: true, picked: null, pickedMulti: [], multiSubmitted: false };
      }
      return {
        ...state,
        index: state.index + 1,
        picked: null,
        pickedMulti: [],
        multiSubmitted: false,
      };
    case 'FINISH':
      return {
        ...state,
        done: true,
        picked: null,
        pickedMulti: [],
        multiSubmitted: false,
      };
    case 'RESTART':
      return { ...initialQuizState(), shuffleSeed: action.seed };
    default:
      return state;
  }
}

export function quizAccuracy(score: number, total: number): number {
  const safeScore = Number.isFinite(score) ? Math.max(0, score) : 0;
  const safeTotal = Number.isFinite(total) ? Math.max(0, total) : 0;
  return safeTotal > 0 ? Math.round((safeScore / safeTotal) * 100) : 0;
}
