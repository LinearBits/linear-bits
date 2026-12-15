export type TwoSumSortedMemoryCue =
  | 'sorted-start'
  | 'sorted-window'
  | 'sorted-weigh'
  | 'sorted-match'
  | 'sorted-light'
  | 'sorted-heavy'
  | 'sorted-return'
  | 'sorted-fixed'
  | 'sorted-needed'
  | 'sorted-range'
  | 'sorted-midpoint'
  | 'sorted-lower-half'
  | 'sorted-upper-half'
  | 'sorted-found';

export interface TwoSumSortedMemoryNote {
  cue: TwoSumSortedMemoryCue;
  title: string;
  detail: string;
  art: { asset: string; position: string; atlas: true };
}

const artByCue: Record<TwoSumSortedMemoryCue, TwoSumSortedMemoryNote['art']> = {
  'sorted-start': { asset: 'two-sum-sorted-panels-a.webp', position: '0% 0%', atlas: true },
  'sorted-window': { asset: 'two-sum-sorted-panels-a.webp', position: '100% 0%', atlas: true },
  'sorted-weigh': { asset: 'two-sum-sorted-panels-a.webp', position: '0% 100%', atlas: true },
  'sorted-match': { asset: 'two-sum-sorted-panels-a.webp', position: '100% 100%', atlas: true },
  'sorted-light': { asset: 'two-sum-sorted-panels-b.webp', position: '100% 0%', atlas: true },
  'sorted-heavy': { asset: 'two-sum-sorted-panels-b.webp', position: '0% 0%', atlas: true },
  'sorted-return': { asset: 'two-sum-sorted-panels-b.webp', position: '0% 100%', atlas: true },
  'sorted-fixed': { asset: 'two-sum-sorted-panels-b.webp', position: '100% 100%', atlas: true },
  'sorted-needed': { asset: 'two-sum-sorted-panels-b.webp', position: '100% 100%', atlas: true },
  'sorted-range': { asset: 'two-sum-sorted-binary-panels.webp', position: '0% 0%', atlas: true },
  'sorted-midpoint': {
    asset: 'two-sum-sorted-binary-panels.webp',
    position: '100% 0%',
    atlas: true,
  },
  'sorted-lower-half': {
    asset: 'two-sum-sorted-binary-panels.webp',
    position: '0% 100%',
    atlas: true,
  },
  'sorted-upper-half': {
    asset: 'two-sum-sorted-binary-panels.webp',
    position: '100% 100%',
    atlas: true,
  },
  'sorted-found': { asset: 'two-sum-sorted-panels-a.webp', position: '100% 100%', atlas: true },
};

const cues: Record<TwoSumSortedMemoryCue, Omit<TwoSumSortedMemoryNote, 'art'>> = {
  'sorted-start': {
    cue: 'sorted-start',
    title: 'Opposing jaws · two pointers',
    detail: 'Ness grips the first jar 2 and last jar 15 on one sorted shelf.',
  },
  'sorted-window': {
    cue: 'sorted-window',
    title: 'Uncrossed jaws · loop',
    detail: 'Only jars still between the jaws can form the answer.',
  },
  'sorted-weigh': {
    cue: 'sorted-weigh',
    title: 'Pair pan · sum',
    detail: 'The current two jars pull against target 9; 2 with 15 is too heavy.',
  },
  'sorted-match': {
    cue: 'sorted-match',
    title: 'Level beam · condition',
    detail: 'Jars 2 and 7 level the 9 weight: this is the matching pair.',
  },
  'sorted-light': {
    cue: 'sorted-light',
    title: 'Light pan · left moves',
    detail: 'For target 18, 2 with 15 is light; only the left jaw can reach a larger jar.',
  },
  'sorted-heavy': {
    cue: 'sorted-heavy',
    title: 'Heavy pan · right moves',
    detail: 'For target 9, the right jaw slides toward smaller jars while left 2 stays fixed.',
  },
  'sorted-return': {
    cue: 'sorted-return',
    title: 'Brass plates · return',
    detail: 'Ness catches one-based positions 1 and 2; the jar values stay on the shelf.',
  },
  'sorted-fixed': {
    cue: 'sorted-fixed',
    title: 'Fixed jar · outer loop',
    detail: 'Ness anchors one jar and searches only the later sorted jars.',
  },
  'sorted-needed': {
    cue: 'sorted-needed',
    title: 'Needed jar · complement',
    detail: 'Target 9 beside fixed 2 leaves a tangible needed-7 ticket.',
  },
  'sorted-range': {
    cue: 'sorted-range',
    title: 'Gated shelf · search loop',
    detail: 'The gates keep only later jars in the active search interval.',
  },
  'sorted-midpoint': {
    cue: 'sorted-midpoint',
    title: 'Bisecting blade · middle',
    detail: 'A brass blade tests the middle jar before either half is discarded.',
  },
  'sorted-lower-half': {
    cue: 'sorted-lower-half',
    title: 'Too small · raise low',
    detail: 'A small middle jar and everything before it fall behind one gate.',
  },
  'sorted-upper-half': {
    cue: 'sorted-upper-half',
    title: 'Big enough · lower high',
    detail: 'The upper gate closes at the middle jar; smaller jars remain possible.',
  },
  'sorted-found': {
    cue: 'sorted-found',
    title: 'Needed jar found',
    detail: 'The surviving 7 joins fixed 2 and levels target 9.',
  },
};

export function twoSumSortedMemoryNotes(
  itemId: string,
  source: string,
): ReadonlyMap<number, TwoSumSortedMemoryNote> {
  const notes = new Map<number, TwoSumSortedMemoryNote>();
  if (itemId !== 'two-sum-sorted') return notes;

  const lines = source.split('\n');
  const binarySearch = lines.some((line) => /\bmiddle\b/.test(line));
  lines.forEach((line, index) => {
    const code = line.replace(/\s+/g, '');
    let cue: TwoSumSortedMemoryCue | null = null;

    if (binarySearch) {
      if (/^(?:forleft,|for\(intleft=)/.test(code)) cue = 'sorted-fixed';
      else if (/complement(?::=|=)target-/.test(code)) cue = 'sorted-needed';
      else if (/^(?:forlow<high|while\(?low<high)/.test(code)) cue = 'sorted-range';
      else if (/middle(?::=|=)low\+/.test(code)) cue = 'sorted-midpoint';
      else if (/if\(?numbers\[middle\]<complement/.test(code)) cue = 'sorted-lower-half';
      else if (/\bhigh=middle;?/.test(code)) cue = 'sorted-upper-half';
      else if (
        /if\(?low<(?:len\(numbers\)|numbers\.length)/.test(code) &&
        /numbers\[low\]==complement/.test(code)
      )
        cue = 'sorted-found';
      else if (/^return(?:\[\]int\{|newint\[\]|\[)/.test(code) && /left\+1/.test(code))
        cue = 'sorted-return';
    } else {
      if (/^(?:lo,hi:=0,|intlow=0,high=|low,high=0,)/.test(code)) cue = 'sorted-start';
      else if (/^(?:forlo<hi|while\(?low<high)/.test(code)) cue = 'sorted-window';
      else if (/(?:sum|total)(?::=|=)numbers\[/.test(code)) cue = 'sorted-weigh';
      else if (/(?:sum|total)==target/.test(code) && /^if/.test(code) && /return/.test(code))
        cue = 'sorted-return';
      else if (/(?:sum|total)==target/.test(code)) cue = 'sorted-match';
      else if (/^return(?:\[\]int\{|newint\[\]|\[)/.test(code) && /\+1/.test(code))
        cue = 'sorted-return';
      else if (/(?:sum|total)<target/.test(code)) cue = 'sorted-light';
      else if (/^default:/.test(code) || /^elsehigh--/.test(code) || /^else:$/.test(code))
        cue = 'sorted-heavy';
    }

    if (cue) notes.set(index, { ...cues[cue], art: artByCue[cue] });
  });
  return notes;
}
