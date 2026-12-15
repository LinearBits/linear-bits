/**
 * Multi-course story overlay shape.
 *
 * Graphs ships as the Archipelago world; additional courses (e.g. backtracking)
 * can register their own StoryWorld without reshaping the archipelago data.
 */

export interface StoryRegion {
  id: string;
  courseId: string;
  codeName: string;
  title: string;
  subtitle: string;
  blurb: string;
  order: number;
}

export interface ProblemStory {
  regionId: string;
  chapter: string;
  narrative: string;
}

/** One narrative world layered over a single course. */
export interface StoryWorld {
  id: string;
  courseId: string;
  regions: StoryRegion[];
  /** Problem id → story framing within this world. */
  problemStory: Record<string, ProblemStory>;
}
