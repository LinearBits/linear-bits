type TwoSumMemoryCue =
  | 'cabinet'
  | 'aisle'
  | 'lookup'
  | 'hook-answer'
  | 'answer'
  | 'hang'
  | 'outer-trial'
  | 'inner-trial'
  | 'pair-test'
  | 'trial-answer';

export interface TwoSumMemoryNote {
  cue: TwoSumMemoryCue;
  title: string;
  detail: string;
}

const CABINET: TwoSumMemoryNote = {
  cue: 'cabinet',
  title: 'Key cabinet · map',
  detail: 'Quest hangs a seen value on a brass hook; its pouch keeps the earlier index.',
};
const AISLE: TwoSumMemoryNote = {
  cue: 'aisle',
  title: 'One-way tray · for loop',
  detail: 'Empty slots stay behind the ratchet as Quest reaches the next value.',
};
const LOOKUP: TwoSumMemoryNote = {
  cue: 'lookup',
  title: 'Lens · complement condition',
  detail: 'Before hanging 7, Quest searches the cabinet for the missing 2 under target 9.',
};
const HANG: TwoSumMemoryNote = {
  cue: 'hang',
  title: 'Hang the current tag',
  detail: 'The lens found no partner, so Quest hangs this value and its index for later.',
};
const HOOK_ANSWER: TwoSumMemoryNote = {
  cue: 'hook-answer',
  title: 'Hook answered · condition',
  detail: 'The stored 2-hook pulls toward arriving 7: the missing partner was there.',
};
const ANSWER: TwoSumMemoryNote = {
  cue: 'answer',
  title: 'Index pouches · return',
  detail: 'Quest drops pouches 1 and 3 into the answer tray, leaving values 2 and 7 behind.',
};
const OUTER_TRIAL: TwoSumMemoryNote = {
  cue: 'outer-trial',
  title: 'Fixed clamp · outer loop',
  detail: 'Quest clamps one tag in place before trying the later stands.',
};
const INNER_TRIAL: TwoSumMemoryNote = {
  cue: 'inner-trial',
  title: 'Sliding carriage · inner loop',
  detail: 'The fixed 2 stays put while a later tag rides the rail past each trial.',
};
const PAIR_TEST: TwoSumMemoryNote = {
  cue: 'pair-test',
  title: 'Balance gate · condition',
  detail: 'The 2 and 7 tags balance the target 9 weight, clicking the latch open.',
};
const TRIAL_ANSWER: TwoSumMemoryNote = {
  cue: 'trial-answer',
  title: 'Released pouches · return',
  detail: 'The matched stands release position pouches 1 and 3 into Quest’s tray.',
};

export function twoSumMemoryNotes(
  itemId: string,
  source: string,
): ReadonlyMap<number, TwoSumMemoryNote> {
  const notes = new Map<number, TwoSumMemoryNote>();
  if (itemId !== 'prep-arrays-two-sum') return notes;

  const lines = source.split('\n');
  const hasCabinet = lines.some(
    (line) => /\bseen\b/.test(line) && /(?:\bmap\[|\bHashMap\b|=\s*\{\})/.test(line),
  );
  const loops = lines.flatMap((line, index) => (/^\s*for\b/.test(line) ? [index] : []));

  if (hasCabinet) {
    lines.forEach((line, index) => {
      if (/\bseen\b/.test(line) && /(?:\bmap\[|\bHashMap\b|=\s*\{\})/.test(line)) {
        notes.set(index, CABINET);
      } else if (/\bseen\.get\s*\(\s*target\s*-\s*v\s*\)/.test(line)) {
        notes.set(index, LOOKUP);
      } else if (/^\s*if\b/.test(line) && /\bj\s*!=\s*null\b/.test(line)) {
        notes.set(index, HOOK_ANSWER);
      } else if (
        /^\s*if\b/.test(line) &&
        /(?:\bseen\s*\[\s*target\s*-\s*v\s*\]|\btarget\s*-\s*v\s+in\s+seen\b)/.test(line)
      ) {
        notes.set(index, LOOKUP);
      } else if (/\bseen(?:\s*\[\s*v\s*\]\s*=|\.put\s*\(\s*v\s*,\s*i\s*\))/.test(line)) {
        notes.set(index, HANG);
      } else if (
        /^\s*return\b/.test(line) &&
        /(?:\bj\s*,\s*i\b|\bseen\s*\[\s*target\s*-\s*v\s*\])/.test(line)
      ) {
        notes.set(index, ANSWER);
      }
    });
    if (loops[0] != null) notes.set(loops[0], AISLE);
  } else if (loops.length >= 2) {
    notes.set(loops[0]!, OUTER_TRIAL);
    notes.set(loops[1]!, INNER_TRIAL);
    lines.forEach((line, index) => {
      if (
        /^\s*if\b/.test(line) &&
        /\bnums\s*\[\s*left\s*\]\s*\+\s*nums\s*\[\s*right\s*\]\s*==\s*target\b/.test(line)
      ) {
        notes.set(index, PAIR_TEST);
      } else if (/^\s*return\b/.test(line) && /\bleft\s*,\s*right\b/.test(line)) {
        notes.set(index, TRIAL_ANSWER);
      }
    });
  }

  return notes;
}
