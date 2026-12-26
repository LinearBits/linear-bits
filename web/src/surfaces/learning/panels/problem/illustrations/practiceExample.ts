import type { mathDiagrams } from './mathDiagrams';

export type ExampleRow = {
  label: string;
  values: string[];
  focus: number[];
  muted: number[];
};

export type PracticeExample = {
  caption: string;
  result: string;
  display?: string;
  rows?: ExampleRow[];
  diagram?:
    | 'mirror'
    | 'gap'
    | 'compass'
    | 'intervals'
    | 'tree'
    | 'roads'
    | 'critical'
    | keyof typeof mathDiagrams;
};

export function scene(
  caption: string,
  result: string,
  rows: ExampleRow[],
  display?: string,
): PracticeExample {
  return { caption, result, rows, ...(display ? { display } : {}) };
}

export function row(
  label: string,
  values: string,
  focus: number[] = [],
  muted: number[] = [],
): ExampleRow {
  return { label, values: values.split(' '), focus, muted };
}
