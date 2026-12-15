type PublishedRoomCue =
  | 'stairs-base'
  | 'stairs-pair'
  | 'stairs-climb'
  | 'stairs-combine'
  | 'edit-border'
  | 'edit-grid'
  | 'edit-match'
  | 'edit-change'
  | 'islands-scan'
  | 'islands-start'
  | 'islands-flood'
  | 'islands-stop'
  | 'islands-stamp'
  | 'islands-result'
  | 'topo-scan'
  | 'topo-follow'
  | 'topo-finish'
  | 'topo-reverse';

export interface PublishedRoomMemoryNote {
  cue: PublishedRoomCue;
  title: string;
  detail: string;
}

const cues: Record<PublishedRoomCue, PublishedRoomMemoryNote> = {
  'stairs-base': {
    cue: 'stairs-base',
    title: 'First two steps',
    detail:
      'One step has one path; two steps have two. Ness checks these jars before climbing higher.',
  },
  'stairs-pair': {
    cue: 'stairs-pair',
    title: 'Only two jars to carry',
    detail: 'The next count needs just the two steps below it, so older jars stay on the shelf.',
  },
  'stairs-climb': {
    cue: 'stairs-climb',
    title: 'Climb one step at a time',
    detail: 'Ness fills each higher step only after its two lower counts are ready.',
  },
  'stairs-combine': {
    cue: 'stairs-combine',
    title: 'Two arrivals fill one jar',
    detail:
      'Five ways from two steps below and eight from one below pour into thirteen ways at the next step.',
  },
  'edit-border': {
    cue: 'edit-border',
    title: 'Empty-word edge',
    detail:
      'Along the board edge, each extra letter takes one insert or delete before any interior comparison.',
  },
  'edit-grid': {
    cue: 'edit-grid',
    title: 'Two prefixes meet',
    detail:
      'Ness fills one square for each source and target prefix; above, left, and diagonal are already filled.',
  },
  'edit-match': {
    cue: 'edit-match',
    title: 'Matching tiles · diagonal',
    detail: 'Equal letters follow the diagonal groove. No edit coin is added.',
  },
  'edit-change': {
    cue: 'edit-change',
    title: 'Three tracks · one edit',
    detail: 'A mismatch takes the cheapest of above, left, and diagonal, then adds one edit coin.',
  },
  'islands-scan': {
    cue: 'islands-scan',
    title: 'Row and column finder',
    detail: 'Bruno scans every grid square so a separate land patch cannot be missed.',
  },
  'islands-start': {
    cue: 'islands-start',
    title: 'Fresh land · one marker',
    detail:
      'An unvisited sand square begins one island; Bruno plants one marker before flooding its connected land.',
  },
  'islands-flood': {
    cue: 'islands-flood',
    title: 'Four connected neighbors',
    detail:
      'The flood travels through sand above, below, left, and right. Diagonal squares do not connect.',
  },
  'islands-stop': {
    cue: 'islands-stop',
    title: 'Water and edge stop',
    detail:
      'The flood returns at the grid edge, water, or land already marked. None begins a new branch.',
  },
  'islands-stamp': {
    cue: 'islands-stamp',
    title: 'Stamp visited land',
    detail: 'Bruno marks this island as visited so the row scan cannot count it twice.',
  },
  'islands-result': {
    cue: 'islands-result',
    title: 'One marker per island',
    detail:
      'The count holds one marker for each separate connected patch of land found by the full scan.',
  },
  'topo-scan': {
    cue: 'topo-scan',
    title: 'Check every part',
    detail:
      'Ness checks each bicycle part, including an isolated one, for an unfinished dependency walk.',
  },
  'topo-follow': {
    cue: 'topo-follow',
    title: 'Follow the dependency string',
    detail:
      'Ness follows a part’s outgoing strings to unfinished parts before letting the parent finish.',
  },
  'topo-finish': {
    cue: 'topo-finish',
    title: 'Finish before stacking',
    detail: 'Bruno stacks a part only after every part it points to has finished.',
  },
  'topo-reverse': {
    cue: 'topo-reverse',
    title: 'Flip the finish stack',
    detail: 'The finish pile is backward for assembly; flipping it places each prerequisite first.',
  },
};

export const publishedRoomItemIds = new Set([
  'climbing-stairs',
  'imp-58-climbing-stairs',
  'edit-distance',
  'imp-61-edit-distance',
  'number-of-islands',
  'imp-24-number-of-islands',
  'topological-sort',
  'imp-0-08-topological-sort-with-dfs',
]);

function cueForLine(itemId: string, line: string): PublishedRoomCue | null {
  const code = line.replace(/\s+/g, '');
  if (!code || /^(?:\/\/|#|\/\*)/.test(code) || /^\*\s/.test(line.trim())) return null;

  if (itemId === 'climbing-stairs' || itemId === 'imp-58-climbing-stairs') {
    if (/^ifn(?:<=2|<3)/.test(code)) return 'stairs-base';
    if (/(?:prev,cur|previous,current|first,second)(?::=|=)/.test(code) && /1,2/.test(code))
      return 'stairs-pair';
    if (/^for.*(?:i|step).*3/.test(code) || /^while.*(?:i|step).*n/.test(code))
      return 'stairs-climb';
    if (/(?:prev\+cur|previous\+current|first\+second)/.test(code)) return 'stairs-combine';
    if (/^return(?:cur|current|second);?$/.test(code)) return 'stairs-combine';
  }

  if (itemId === 'edit-distance' || itemId === 'imp-61-edit-distance') {
    if (/^dp(?::=|=).*make|^dp(?::=|=).*\[|^dp=\[/.test(code)) return 'edit-grid';
    if (/^dp\[i\]\[0\]=|^dp\[0\]\[j\]=/.test(code)) return 'edit-border';
    if (/^for.*(?:i|j).*[:=].*1|^for(?:i|j)inrange\(1/.test(code)) return 'edit-grid';
    if (/^(?:if|elif).*word1\[.*\]==word2\[/.test(code)) return 'edit-match';
    if (/^dp\[.*\]\[.*\]=dp\[.*-1\]\[.*-1\]/.test(code)) return 'edit-match';
    if (/^(?:dp\[.*\]\[.*\]=|memo\[.*\]=).*\bmin\(/.test(code) || /(?:^|[=(])1\+min\(/.test(code))
      return 'edit-change';
    if (/^return(?:dp\[.*\]\[.*\]|memo\[.*\]);?$/.test(code)) return 'edit-grid';
  }

  if (itemId === 'number-of-islands' || itemId === 'imp-24-number-of-islands') {
    if (/^for(?:r|c)(?::=|in)|^for\((?:int)?(?:r|c)=/.test(code)) return 'islands-scan';
    if (/^ifgrid\[r\]\[c\]==/.test(code)) return 'islands-start';
    if (/^ifgrid\[r\]\[c\]!=/.test(code)) return 'islands-stop';
    if (/^(?:cnt|count)\+\+|^(?:cnt|count)\+=1/.test(code)) return 'islands-start';
    if (/^grid\[r\]\[c\]=(?:'0'|"0")/.test(code)) return 'islands-stamp';
    if (/^if.*(?:r<0|c<0|grid\[r\]\[c\])/.test(code)) return 'islands-stop';
    if (/^(?:btFloodFill|dfs|flood|q=append|q\.append)/.test(code)) return 'islands-flood';
    if (/^return(?:cnt|count);?$/.test(code)) return 'islands-result';
  }

  if (itemId === 'topological-sort' || itemId === 'imp-0-08-topological-sort-with-dfs') {
    if (/^visited(?::=|=)|^fori(?::=|in)|^for\(inti=/.test(code)) return 'topo-scan';
    if (/^if!visited\[i\]|^ifnotvisited\[i\]/.test(code)) return 'topo-scan';
    if (/^if!visited\[|^ifnotvisited\[/.test(code)) return 'topo-follow';
    if (/^(?:btTopoSort|dfs)\(|^visited\[v\]=true|^for_,nb:=rangeadj\[|^fornbinadj\[/.test(code))
      return 'topo-follow';
    if (/(?:stack=append\(stack,|stack\.append\(|\*stack=append\(\*stack,)/.test(code))
      return 'topo-finish';
    if (/^fori,j:=0,len\(stack\)-1|^stack\[i\],stack\[j\]=|^stack\.reverse\(/.test(code))
      return 'topo-reverse';
    if (/^returnstack;?$/.test(code)) return 'topo-reverse';
  }
  return null;
}

export function publishedRoomMemoryNotes(
  itemId: string,
  source: string,
): ReadonlyMap<number, PublishedRoomMemoryNote> {
  const notes = new Map<number, PublishedRoomMemoryNote>();
  if (!publishedRoomItemIds.has(itemId)) return notes;
  source.split('\n').forEach((line, index) => {
    const cue = cueForLine(itemId, line);
    if (cue) notes.set(index, cues[cue]);
  });
  return notes;
}
