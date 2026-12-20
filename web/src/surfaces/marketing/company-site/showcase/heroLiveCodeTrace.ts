export const LIVE_CODE_LINES: readonly string[] = [
  'def search(nums, target):',
  '    lo, hi = 0, len(nums) - 1',
  '    while lo <= hi:',
  '        mid = (lo + hi) // 2',
  '        if nums[mid] == target:',
  '            return mid',
  '        if nums[mid] < target:',
  '            lo = mid + 1',
  '        else:',
  '            hi = mid - 1',
  '    return -1',
];

export const LIVE_CODE_NUMS: readonly number[] = [2, 5, 8, 12, 16, 23, 38, 45, 56, 72, 84, 91];

export const LIVE_CODE_TARGETS: readonly number[] = [72, 8, 38];

export interface LiveCodeStep {
  readonly line: number;
  readonly lo: number;
  readonly hi: number;
  readonly mid: number | null;
  readonly found: number | null;
  readonly probes: number;
  readonly note: string;
}

export function traceBinarySearch(nums: readonly number[], target: number): LiveCodeStep[] {
  let lo = 0;
  let hi = nums.length - 1;
  let probes = 0;
  const steps: LiveCodeStep[] = [
    { line: 1, lo, hi, mid: null, found: null, probes, note: `lo = 0, hi = ${hi}` },
  ];
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const value = nums[mid]!;
    probes += 1;
    steps.push({
      line: 3,
      lo,
      hi,
      mid,
      found: null,
      probes,
      note: `mid = ${mid} → nums[mid] = ${value}`,
    });
    if (value === target) {
      steps.push({
        line: 5,
        lo,
        hi,
        mid,
        found: mid,
        probes,
        note: `found ${target} at index ${mid}`,
      });
      return steps;
    }
    if (value < target) {
      lo = mid + 1;
      steps.push({
        line: 7,
        lo,
        hi,
        mid,
        found: null,
        probes,
        note: `${value} < ${target} → lo = ${lo}`,
      });
    } else {
      hi = mid - 1;
      steps.push({
        line: 9,
        lo,
        hi,
        mid,
        found: null,
        probes,
        note: `${value} > ${target} → hi = ${hi}`,
      });
    }
  }
  steps.push({
    line: 10,
    lo,
    hi,
    mid: null,
    found: null,
    probes,
    note: `${target} not found → -1`,
  });
  return steps;
}

export const LIVE_CODE_LINE_OFFSETS: readonly number[] = LIVE_CODE_LINES.reduce<number[]>(
  (offsets, _line, index) => {
    offsets.push(index === 0 ? 0 : offsets[index - 1]! + LIVE_CODE_LINES[index - 1]!.length + 1);
    return offsets;
  },
  [],
);

export const LIVE_CODE_TOTAL_CHARS =
  LIVE_CODE_LINE_OFFSETS[LIVE_CODE_LINES.length - 1]! +
  LIVE_CODE_LINES[LIVE_CODE_LINES.length - 1]!.length;
