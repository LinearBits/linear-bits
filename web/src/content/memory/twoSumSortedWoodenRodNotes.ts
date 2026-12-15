import {
  twoSumSortedMemoryNotes,
  type TwoSumSortedMemoryCue,
  type TwoSumSortedMemoryNote,
} from './twoSumSortedMemoryNotes';

const art: Record<TwoSumSortedMemoryCue, TwoSumSortedMemoryNote['art']> = {
  'sorted-start': {
    asset: 'two-sum-sorted-wooden-rods-panels-a.webp',
    position: '0% 0%',
    atlas: true,
  },
  'sorted-window': {
    asset: 'two-sum-sorted-wooden-rods-panels-a.webp',
    position: '100% 0%',
    atlas: true,
  },
  'sorted-weigh': {
    asset: 'two-sum-sorted-wooden-rods-panels-a.webp',
    position: '0% 100%',
    atlas: true,
  },
  'sorted-match': {
    asset: 'two-sum-sorted-wooden-rods-panels-a.webp',
    position: '100% 100%',
    atlas: true,
  },
  'sorted-light': {
    asset: 'two-sum-sorted-wooden-rods-panels-b.webp',
    position: '100% 0%',
    atlas: true,
  },
  'sorted-heavy': {
    asset: 'two-sum-sorted-wooden-rods-panels-b.webp',
    position: '0% 0%',
    atlas: true,
  },
  'sorted-return': {
    asset: 'two-sum-sorted-wooden-rods-panels-b.webp',
    position: '0% 100%',
    atlas: true,
  },
  'sorted-fixed': {
    asset: 'two-sum-sorted-wooden-rods-panels-b.webp',
    position: '100% 100%',
    atlas: true,
  },
  'sorted-needed': {
    asset: 'two-sum-sorted-wooden-rods-panels-b.webp',
    position: '100% 100%',
    atlas: true,
  },
  'sorted-range': {
    asset: 'two-sum-sorted-wooden-rods-binary-panels.webp',
    position: '0% 0%',
    atlas: true,
  },
  'sorted-midpoint': {
    asset: 'two-sum-sorted-wooden-rods-binary-panels.webp',
    position: '100% 0%',
    atlas: true,
  },
  'sorted-lower-half': {
    asset: 'two-sum-sorted-wooden-rods-binary-panels.webp',
    position: '0% 100%',
    atlas: true,
  },
  'sorted-upper-half': {
    asset: 'two-sum-sorted-wooden-rods-binary-panels.webp',
    position: '100% 100%',
    atlas: true,
  },
  'sorted-found': {
    asset: 'two-sum-sorted-wooden-rods-panels-a.webp',
    position: '100% 100%',
    atlas: true,
  },
};

const copy: Record<TwoSumSortedMemoryCue, Pick<TwoSumSortedMemoryNote, 'title' | 'detail'>> = {
  'sorted-start': {
    title: 'Opposing jaws · sorted rods',
    detail: 'Ness starts at the two-unit rod in slot 1 and the fifteen-unit rod in slot 4.',
  },
  'sorted-window': {
    title: 'Uncrossed jaws · loop',
    detail: 'The pointer jaws bound the rods that can still make the nine-unit fit.',
  },
  'sorted-weigh': {
    title: 'Length channel · sum',
    detail: 'The two active rod lengths join; two plus fifteen overhangs the nine-unit channel.',
  },
  'sorted-match': {
    title: 'Flush join · equality',
    detail: 'The two-unit and seven-unit rod shadows fill the nine-unit channel exactly.',
  },
  'sorted-light': {
    title: 'One-unit gap · left moves',
    detail:
      'For a target of eighteen, two plus fifteen leaves one unit open; the left jaw advances.',
  },
  'sorted-heavy': {
    title: 'Overhang · right moves',
    detail: 'For a target of nine, the long right rod overhangs; only the right jaw slides inward.',
  },
  'sorted-return': {
    title: 'Brass plates · return',
    detail: 'Ness returns one-based slot plates 1 and 2, not the rod lengths.',
  },
  'sorted-fixed': {
    title: 'Anchored rod · outer loop',
    detail: 'The two-unit rod stays fixed while later sorted rods are searched.',
  },
  'sorted-needed': {
    title: 'Open gap · complement',
    detail: 'The nine-unit channel holds two units, leaving a seven-unit space to find.',
  },
  'sorted-range': {
    title: 'Gated rods · search interval',
    detail: 'Only rods after the fixed one remain in the binary-search interval.',
  },
  'sorted-midpoint': {
    title: 'Middle rod · probe',
    detail: 'A brass blade tests the middle rod before either half is ruled out.',
  },
  'sorted-lower-half': {
    title: 'Short middle · raise low',
    detail:
      'In the eighteen-unit probe, the needed length is sixteen; an eleven-unit middle is short.',
  },
  'sorted-upper-half': {
    title: 'Long middle · lower high',
    detail: 'For the nine-unit target, the needed rod is seven; an eleven-unit middle is too long.',
  },
  'sorted-found': {
    title: 'Needed rod found',
    detail: 'The seven-unit rod joins the fixed two-unit rod for an exact nine-unit fit.',
  },
};

export function twoSumSortedWoodenRodNotes(
  source: string,
): ReadonlyMap<number, TwoSumSortedMemoryNote> {
  return new Map(
    [...twoSumSortedMemoryNotes('two-sum-sorted', source)].map(([line, note]) => [
      line,
      { ...note, ...copy[note.cue], art: art[note.cue] },
    ]),
  );
}
