type ThreeSumMemoryCue =
  | 'three-sort'
  | 'three-pivot'
  | 'three-pivot-skip'
  | 'three-jaws'
  | 'three-sweep'
  | 'three-balance'
  | 'three-light'
  | 'three-heavy'
  | 'three-match'
  | 'three-values'
  | 'three-advance'
  | 'three-pointer-skip'
  | 'three-result'
  | 'three-seen'
  | 'three-third'
  | 'three-needed'
  | 'three-lookup'
  | 'three-unique'
  | 'three-result-sort';

export interface ThreeSumMemoryNote {
  cue: ThreeSumMemoryCue;
  title: string;
  detail: string;
}

const cues: Record<ThreeSumMemoryCue, ThreeSumMemoryNote> = {
  'three-sort': {
    cue: 'three-sort',
    title: 'Iron runway · sort',
    detail: 'One chute settles the heavy cubes from −4 through 2 in ascending order.',
  },
  'three-pivot': {
    cue: 'three-pivot',
    title: 'Fixed vise · outer loop',
    detail: 'Ness clamps one pivot; every pair search happens to its right.',
  },
  'three-pivot-skip': {
    cue: 'three-pivot-skip',
    title: 'Twin pivot stop · continue',
    detail: 'A second identical pivot cannot enter the same clamp and repeat its triplets.',
  },
  'three-jaws': {
    cue: 'three-jaws',
    title: 'Two jaws after the pivot',
    detail: 'The pivot stays fixed while jaws take the first later cube and the far-right cube.',
  },
  'three-sweep': {
    cue: 'three-sweep',
    title: 'One rail · inner loop',
    detail: 'Only cubes between the opposing jaws remain for this pivot.',
  },
  'three-balance': {
    cue: 'three-balance',
    title: 'Three-pan balance · sum',
    detail: 'Pivot, left, and right each fill one pan; the needle compares them with zero.',
  },
  'three-light': {
    cue: 'three-light',
    title: 'Below zero · left moves',
    detail: 'A light triple can grow only when the left jaw reaches a larger cube.',
  },
  'three-heavy': {
    cue: 'three-heavy',
    title: 'Above zero · right moves',
    detail: 'A heavy triple shrinks only when the right jaw reaches a smaller cube.',
  },
  'three-match': {
    cue: 'three-match',
    title: 'Needle at zero',
    detail: 'The clamped −1 and jaws on −1 and 2 level the three-pan balance.',
  },
  'three-values': {
    cue: 'three-values',
    title: 'Three cubes · append',
    detail: 'The basket receives values [−1, −1, 2], never their positions.',
  },
  'three-advance': {
    cue: 'three-advance',
    title: 'One crank · move both jaws',
    detail: 'After recording a match, one geared crank moves both jaws inward.',
  },
  'three-pointer-skip': {
    cue: 'three-pointer-skip',
    title: 'Twin cube · skip neighbor',
    detail: 'A passive stop keeps an equal neighbor from making the same triplet again.',
  },
  'three-result': {
    cue: 'three-result',
    title: 'Unique value baskets · return',
    detail: 'Only the distinct value triplets [−1, −1, 2] and [−1, 0, 1] remain.',
  },
  'three-seen': {
    cue: 'three-seen',
    title: 'Previous-value cubbies · set',
    detail: 'Ness keeps earlier values on hooks without index pouches.',
  },
  'three-third': {
    cue: 'three-third',
    title: 'Moving third · inner loop',
    detail: 'The first pivot stays clamped while each later third cube travels the rail.',
  },
  'three-needed': {
    cue: 'three-needed',
    title: 'Missing middle cube',
    detail: 'Pivot −1 and arriving 2 leave an empty pan shaped for earlier −1.',
  },
  'three-lookup': {
    cue: 'three-lookup',
    title: 'Earlier hook answered',
    detail: 'The needed −1 already hangs in the previous-value cubbies.',
  },
  'three-unique': {
    cue: 'three-unique',
    title: 'One slot per triplet',
    detail: 'A duplicate [−1, −1, 2] basket cannot enter an occupied slot.',
  },
  'three-result-sort': {
    cue: 'three-result-sort',
    title: 'Ordered triplet baskets',
    detail: 'Ness places distinct value baskets in lexicographic order.',
  },
};

export function threeSumMemoryNotes(
  itemId: string,
  source: string,
): ReadonlyMap<number, ThreeSumMemoryNote> {
  const notes = new Map<number, ThreeSumMemoryNote>();
  if (itemId !== 'three-sum-core') return notes;

  const lines = source.split('\n');
  const hashSearch = lines.some((line) => /\bprevious\b/.test(line));
  const explicitMatch = lines.some((line) => /\bif\s+sum\s*==\s*0\b/.test(line));

  lines.forEach((line, index) => {
    const code = line.replace(/\s+/g, '');
    const previous = (lines[index - 1] ?? '').replace(/\s+/g, '');
    let cue: ThreeSumMemoryCue | null = null;

    if (/^(?:sort\.Ints\(nums\)|Arrays\.sort\(nums\)|nums\.sort\(\))/.test(code)) {
      cue = 'three-sort';
    } else if (
      /(?:nums\[(?:i|first)\]==nums\[(?:i|first)-1\]|value==nums\[(?:index|first)-1\])/.test(
        code,
      ) &&
      /^if/.test(code)
    ) {
      cue = 'three-pivot-skip';
    } else if (
      /^(?:fori:=|for\(inti=|forindex,valueinenumerate\(nums\)|forfirst:=|for\(intfirst=|forfirst,valueinenumerate\(nums\))/.test(
        code,
      )
    ) {
      cue = 'three-pivot';
    } else if (hashSearch) {
      if (/found(?::=|=)(?:make\(|set\(\)|newHashSet)/.test(code)) cue = 'three-unique';
      else if (/previous(?::=|=)(?:make\(|set\(\)|newHashSet)/.test(code)) cue = 'three-seen';
      else if (/^(?:forthird:=|for\(intthird=|forthirdinrange\()/.test(code)) cue = 'three-third';
      else if (/second(?::=|=)-/.test(code)) cue = 'three-needed';
      else if (
        /^if.*(?:previous\[second\]|secondinprevious|previous\.contains\(second\))/.test(code)
      )
        cue = 'three-lookup';
      else if (/^if.*(?:found\[triple\]|triplenotinfound|found\.add\(triple\))/.test(code))
        cue = 'three-unique';
      else if (/triple(?::=|=)/.test(code)) cue = 'three-values';
      else if (/(?:result|res)(?:=append\(|\.append\(|\.add\()/.test(code) && /triple/.test(code))
        cue = 'three-values';
      else if (/previous(?:\[nums\[third\]\]=|\.add\(nums\[third\]\))/.test(code))
        cue = 'three-seen';
      else if (/^(?:sort\.Slice\(result|result\.sort\()/.test(code)) cue = 'three-result-sort';
      else if (/^return(?:result|res);?$/.test(code)) cue = 'three-result';
    } else {
      if (/^(?:l,r:=i\+1|intlow=i\+1|low,high=index\+1)/.test(code)) cue = 'three-jaws';
      else if (/^(?:for|while).*nums\[(?:l|low|r|high)\]==nums\[(?:l|low|r|high)[+-]1\]/.test(code))
        cue = 'three-pointer-skip';
      else if (/^(?:forl<r|while\(?low<high)/.test(code)) cue = 'three-sweep';
      else if (/^(?:int)?(?:sum|total)(?::=|=)/.test(code) && /nums\[/.test(code))
        cue = 'three-balance';
      else if (/^ifsum==0/.test(code)) cue = 'three-match';
      else if (/(?:if|elif)(?:\()?\s*(?:sum|total)<0/.test(code)) cue = 'three-light';
      else if (/(?:if|elif)(?:\()?\s*(?:sum|total)>0/.test(code)) cue = 'three-heavy';
      else if (/^(?:\})?else\{?$|^else:$/.test(code))
        cue = explicitMatch ? 'three-heavy' : 'three-match';
      else if (
        /(?:res=append\(|result\.append\(|result\.add\(List\.of\()/.test(code) &&
        /nums\[|value/.test(code)
      )
        cue = 'three-values';
      else if (
        /^(?:l\+\+|low\+=1)$/.test(code) &&
        /(?:res=append\(|result\.append\()/.test(previous)
      )
        cue = 'three-advance';
      else if (/^return(?:result|res);?$/.test(code)) cue = 'three-result';
    }

    if (cue) notes.set(index, cues[cue]);
  });
  return notes;
}
