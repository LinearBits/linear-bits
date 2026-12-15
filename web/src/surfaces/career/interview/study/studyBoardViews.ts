import type { StudyBoardApi } from './useStudyBoardDocument';

/**
 * `memo`'s props check for a view of part of the board: other props by
 * identity; the board by the `keys` the view reads, plus every action (they
 * keep their identity until this seat's access or the document changes).
 * With `shareStudyBoard`, an edit to one slice leaves the others' arrays and
 * entries as they were, and views of those slices skip the render.
 */
export function studyBoardViewEqual<P extends { board: StudyBoardApi }>(
  keys: readonly (keyof StudyBoardApi | ((board: StudyBoardApi) => unknown))[],
): (prev: Readonly<P>, next: Readonly<P>) => boolean {
  return (prev, next) => {
    const left = prev as Readonly<Record<string, unknown>>;
    const right = next as Readonly<Record<string, unknown>>;
    const props = Object.keys(right);
    if (props.length !== Object.keys(left).length) return false;
    for (const prop of props) {
      if (prop !== 'board' && !Object.is(left[prop], right[prop])) return false;
    }
    const a = prev.board;
    const b = next.board;
    if (a === b) return true;
    for (const key of keys) {
      const same =
        typeof key === 'function' ? Object.is(key(a), key(b)) : Object.is(a[key], b[key]);
      if (!same) return false;
    }
    for (const key of Object.keys(b) as (keyof StudyBoardApi)[]) {
      if (typeof b[key] === 'function' && a[key] !== b[key]) return false;
    }
    return true;
  };
}

/**
 * The shelf as a view that only names problems reads it (the deck's and the
 * discussion's titles and pickers): a note or status edit leaves it the same.
 */
export function studyProblemTitlesSlice(board: StudyBoardApi): string {
  return board.problems.map((problem) => `${problem.id}\u0001${problem.title}`).join('\u0000');
}
