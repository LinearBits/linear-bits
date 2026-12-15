import storyWorlds from '@linearbits/course-algorithms/story-worlds';
import type { ProblemStory, StoryRegion, StoryWorld } from './types';

const STORY_WORLDS: ReadonlyArray<
  Pick<StoryWorld, 'regions'> & { problemStory: Partial<StoryWorld['problemStory']> }
> = storyWorlds;

export function getAllStoryRegions(): StoryRegion[] {
  return STORY_WORLDS.flatMap((w) => w.regions);
}

export function getProblemStory(problemId: string): ProblemStory | undefined {
  for (const world of STORY_WORLDS) {
    const story = world.problemStory[problemId];
    if (story) return story;
  }
  return undefined;
}
