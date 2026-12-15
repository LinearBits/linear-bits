import seeds from '@linearbits/course-data-structures/memory-rooms/arrays-second-solutions';

export type ArraysSecondSolutionSeed = Readonly<{
  approachId: string;
  plateApproved?: boolean;
  plateReviewed?: boolean;
  previewAssetVersion?: number;
  previewAssetDate?: string;
  previewImageWidth?: number;
  previewImageHeight?: number;
  hotspotPositions?: readonly [
    readonly [x: number, y: number],
    readonly [x: number, y: number],
    readonly [x: number, y: number],
  ];
  method: string;
  action: string;
  paradox: string;
  invariant: string;
  stages: readonly [
    readonly [label: string, visual: string, code: string],
    readonly [label: string, visual: string, code: string],
    readonly [label: string, visual: string, code: string],
  ];
}>;

export const ARRAYS_SECOND_SOLUTION_SEEDS = seeds as unknown as Readonly<
  Record<string, ArraysSecondSolutionSeed>
>;
