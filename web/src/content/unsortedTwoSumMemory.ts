export const UNSORTED_TWO_SUM_ID = 'prep-arrays-two-sum' as const;

export const UNSORTED_TWO_SUM_SCENE = {
  sceneKey: 'gate-ledger-complement',
  title: 'The complement ledger',
  description:
    'An unsorted ticket queue approaches a guard who checks a ledger for the matching complement before filing the current ticket.',
  memoryHook: 'Check the complement, then store.',
  tone: 'accent',
  markers: ['unsorted-tickets', 'complement-ledger', 'target-nine'],
} as const;

export const UNSORTED_TWO_SUM_MEMORY = {
  id: UNSORTED_TWO_SUM_ID,
  family: 'lookup-gate',
  title: 'Unsorted Two Sum',
  recognitionCue:
    'Given an unsorted integer array and a target, return the indices of the two different elements whose values sum to the target (exactly one such pair exists) — no order to exploit, so remember what you have seen.',
  invariant:
    'Before processing index i, the map contains exactly the values seen at earlier indices.',
  steps: [
    'Scan left to right and compute complement = target - value.',
    'If the complement is already in the map, return its stored index with the current index.',
    'Otherwise store the current value and index, then continue.',
  ],
  mnemonic: 'Seek the complement before you store the current value.',
  storyBeat:
    'An unsorted crowd streams through Array City’s gate; for each ticket the guard first asks the ledger for its missing partner, and only then files the ticket.',
  storyEncoding:
    'The guard’s ledger is the hash map; checking for the matching ticket before filing prevents pairing a ticket with itself.',
  transition: 'The gate opens onto two polished rails where ticket values are already ordered.',
  timeComplexity: 'O(n) expected',
  spaceComplexity: 'O(n)',
  edgeCases: [
    '[3,3], target 6 → [0,1]: equal values pair only because the second 3 finds the first.',
    '[-3,4,3,90], target 0 → [0,2]: negative values and a zero target use the same complement rule.',
  ],
  pitfall:
    'Storing before checking lets an element pair with itself when target is twice its value: [3,2,4] with target 6 returns [0,0] instead of [1,2].',
  contrastIds: ['two-sum-sorted'],
} as const;
