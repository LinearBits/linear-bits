import { describe, expect, it } from 'vitest';
import { catalogAssetUrl } from '@linearbits/shared/assets';

import { MICRO_CODING_COURSE_IDS } from '@/content/microCodingCourses';
import {
  DATA_STRUCTURE_TOPIC_COURSE_IDS,
  TOPIC_INTRO_COURSE_IDS,
  allDataStructureSceneChoiceLabels,
  dataStructureSceneChoiceLabel,
  dataStructureTopicMedia,
  dataStructureTopicMediaGallery,
  dataStructureTopicQuizMedia,
  dataStructureTopicSuppliedMedia,
  hasTopicIntroMedia,
} from './dataStructureTopicMedia';
import { problemMemoryRooms } from '@/surfaces/learning/learn/memory-room/problemMemoryRooms';

const EXPECTED_SCENES = {
  arrays: ['array', 'array', 'array'],
  strings: ['string', 'string', 'string', 'string'],
  'hash-maps': ['hash-table', 'hash-table', 'hash-table', 'hash-table', 'hash-table', 'set', 'set'],
  'linked-lists': ['linked-list', 'linked-list', 'linked-list', 'linked-list', 'linked-list'],
  'stacks-queues': ['stack', 'stack', 'stack', 'queue', 'queue'],
  trees: ['binary-search-tree', 'binary-search-tree', 'binary-search-tree', 'binary-search-tree'],
  tries: ['tries'],
  heaps: ['heap', 'heap', 'heap', 'heap', 'heap'],
  matrices: ['matrix', 'matrix', 'matrix', 'matrix'],
  database: ['database'],
  graphs: ['graph', 'graph', 'graph', 'graph'],
  design: ['dynamic-array'],
} as const;

describe('dataStructureTopicMedia', () => {
  it('places every supplied image once in its matching data-structure gallery', () => {
    expect(DATA_STRUCTURE_TOPIC_COURSE_IDS).toEqual(Object.keys(EXPECTED_SCENES));

    const suppliedUrls: string[] = [];
    for (const [courseId, expectedScenes] of Object.entries(EXPECTED_SCENES)) {
      const gallery = dataStructureTopicMediaGallery(courseId, courseId);
      expect(
        gallery.map((entry) => entry.sceneId),
        courseId,
      ).toEqual(expectedScenes);
      expect(new Set(gallery.map((entry) => entry.imageUrl)).size, courseId).toBe(gallery.length);
      suppliedUrls.push(
        ...gallery
          .map((entry) => entry.imageUrl)
          .filter((url) => url.includes('/data-structures-cabin/gallery/')),
      );
    }

    expect(suppliedUrls).toHaveLength(30);
    expect(new Set(suppliedUrls)).toHaveLength(30);
  });

  it('resolves the first intro media and rejects unsupported courses', () => {
    expect(dataStructureTopicMedia('arrays', 'Arrays')).toEqual(
      dataStructureTopicMediaGallery('arrays', 'Arrays')[0],
    );
    // Design prefers the track intro over the cabin dynamic-array gallery still.
    expect(dataStructureTopicMedia('design', 'Design')?.sceneId).toBe('design');
    expect(dataStructureTopicMediaGallery('design', 'Design')[0]?.sceneId).toBe('dynamic-array');
    expect(dataStructureTopicMedia('interview-prep', 'Interview')).toBeNull();
    expect(dataStructureTopicMediaGallery('__proto__', 'Unsafe')).toEqual([]);
  });

  it('resolves Backtracking and Go (Micro) intro media from catalog paths', () => {
    const algorithms = dataStructureTopicMedia('algorithms', 'Algorithms');
    expect(algorithms?.sceneId).toBe('algorithms');
    expect(algorithms?.characterName).toBe('Oak');
    expect(algorithms?.imageUrl).toMatch(/\/catalog\/memory-scenes\/algorithms-house\/.*\.webp$/);
    expect(algorithms?.gifUrl).toBeNull();
    expect(algorithms?.videoUrl).toMatch(/\/catalog\/memory-scenes\/algorithms-house\/.*\.mp4$/);
    expect(hasTopicIntroMedia('algorithms')).toBe(true);
    expect(hasTopicIntroMedia('algorithms', 'algorithms')).toBe(true);

    const design = dataStructureTopicMedia('design', 'Design');
    expect(design?.sceneId).toBe('design');
    expect(design?.characterName).toBe('Professor Quest');
    expect(design?.imageUrl).toMatch(/\/catalog\/memory-scenes\/design\/.*\.webp$/);
    expect(design?.gifUrl).toBeNull();
    expect(design?.videoUrl).toMatch(/\/catalog\/memory-scenes\/design\/.*\.mp4$/);
    expect(hasTopicIntroMedia('design')).toBe(true);
    expect(hasTopicIntroMedia('design', 'design')).toBe(true);

    const graphs = dataStructureTopicMedia('graphs', 'Graphs');
    expect(graphs?.sceneId).toBe('graphs');
    expect(graphs?.characterName).toBe('Link Lincoln');
    expect(graphs?.imageUrl).toBe(catalogAssetUrl('memory-scenes/algorithms-house/graphs.webp'));
    expect(graphs?.gifUrl).toBe(catalogAssetUrl('memory-scenes/algorithms-house/graphs.gif'));
    expect(graphs?.videoUrl).toBe(catalogAssetUrl('memory-scenes/algorithms-house/graphs.mp4'));
    // Cabin gallery metaphors remain available for the DS image quiz.
    expect(dataStructureTopicMediaGallery('graphs', 'Graphs')[0]?.sceneId).toBe('graph');
    expect(hasTopicIntroMedia('graphs')).toBe(true);

    const binarySearch = dataStructureTopicMedia('binary-search', 'Binary Search');
    expect(binarySearch?.sceneId).toBe('binary-search');
    expect(binarySearch?.characterName).toBe('H');
    expect(binarySearch?.imageUrl).toMatch(
      /\/catalog\/memory-scenes\/algorithms-house\/binary-search-intro\./,
    );
    expect(binarySearch?.gifUrl).toMatch(
      /\/catalog\/memory-scenes\/algorithms-house\/binary-search-intro\./,
    );
    expect(binarySearch?.videoUrl).toMatch(
      /\/catalog\/memory-scenes\/algorithms-house\/binary-search-intro\./,
    );
    expect(hasTopicIntroMedia('binary-search')).toBe(true);
    expect(hasTopicIntroMedia('binary-search', 'algorithms')).toBe(true);

    const backtracking = dataStructureTopicMedia('backtracking', 'Backtracking');
    expect(backtracking?.sceneId).toBe('backtracking');
    expect(backtracking?.characterName).toBe('Professor Quest');
    expect(backtracking?.imageUrl).toMatch(/\/catalog\/memory-scenes\/algorithms-house\/.*\.webp$/);
    expect(backtracking?.gifUrl).toMatch(/\/catalog\/memory-scenes\/algorithms-house\/.*\.gif$/);
    expect(backtracking?.videoUrl).toMatch(/\/catalog\/memory-scenes\/algorithms-house\/.*\.mp4$/);
    expect(dataStructureTopicMediaGallery('backtracking', 'Backtracking')).toEqual([]);
    expect(dataStructureTopicQuizMedia('backtracking', 'Backtracking')).toEqual([]);
    expect(hasTopicIntroMedia('backtracking')).toBe(true);
    expect(hasTopicIntroMedia('backtracking', 'algorithms')).toBe(true);

    const dynamicProgramming = dataStructureTopicMedia(
      'dynamic-programming',
      'Dynamic Programming',
    );
    expect(dynamicProgramming?.sceneId).toBe('dynamic-programming');
    expect(dynamicProgramming?.characterName).toBe('Leo');
    expect(dynamicProgramming?.imageUrl).toMatch(
      /\/catalog\/memory-scenes\/algorithms-house\/.*\.webp$/,
    );
    expect(dynamicProgramming?.gifUrl).toMatch(
      /\/catalog\/memory-scenes\/algorithms-house\/.*\.gif$/,
    );
    expect(dynamicProgramming?.videoUrl).toMatch(
      /\/catalog\/memory-scenes\/algorithms-house\/.*\.mp4$/,
    );
    expect(dataStructureTopicMediaGallery('dynamic-programming', 'Dynamic Programming')).toEqual(
      [],
    );
    expect(dataStructureTopicQuizMedia('dynamic-programming', 'Dynamic Programming')).toEqual([]);
    expect(hasTopicIntroMedia('dynamic-programming')).toBe(true);
    expect(hasTopicIntroMedia('dynamic-programming', 'algorithms')).toBe(true);

    const greedy = dataStructureTopicMedia('greedy', 'Greedy');
    expect(greedy?.sceneId).toBe('greedy');
    expect(greedy?.characterName).toBe('Badger');
    expect(greedy?.imageUrl).toMatch(/\/catalog\/memory-scenes\/algorithms-house\/greedy\./);
    expect(greedy?.gifUrl).toMatch(/\/catalog\/memory-scenes\/algorithms-house\/greedy\./);
    expect(greedy?.videoUrl).toMatch(/\/catalog\/memory-scenes\/algorithms-house\/greedy\./);
    expect(dataStructureTopicMediaGallery('greedy', 'Greedy')).toEqual([]);
    expect(dataStructureTopicQuizMedia('greedy', 'Greedy')).toEqual([]);
    expect(hasTopicIntroMedia('greedy')).toBe(true);
    expect(hasTopicIntroMedia('greedy', 'algorithms')).toBe(true);

    const slidingWindow = dataStructureTopicMedia('sliding-window', 'Sliding Window');
    expect(slidingWindow?.sceneId).toBe('sliding-window');
    expect(slidingWindow?.characterName).toBe('Tya');
    expect(slidingWindow?.imageUrl).toMatch(
      /\/catalog\/memory-scenes\/algorithms-house\/sliding-window-intro\./,
    );
    expect(slidingWindow?.gifUrl).toMatch(
      /\/catalog\/memory-scenes\/algorithms-house\/sliding-window-intro\./,
    );
    expect(slidingWindow?.videoUrl).toMatch(
      /\/catalog\/memory-scenes\/algorithms-house\/sliding-window-intro\./,
    );
    expect(dataStructureTopicMediaGallery('sliding-window', 'Sliding Window')).toEqual([]);
    expect(dataStructureTopicQuizMedia('sliding-window', 'Sliding Window')).toEqual([]);
    expect(hasTopicIntroMedia('sliding-window')).toBe(true);
    expect(hasTopicIntroMedia('sliding-window', 'algorithms')).toBe(true);

    const math = dataStructureTopicMedia('math', 'Math');
    expect(math?.sceneId).toBe('math');
    expect(math?.characterName).toBe('Bitty');
    expect(math?.imageUrl).toBe(catalogAssetUrl('memory-scenes/algorithms-house/math.webp'));
    expect(math?.gifUrl).toBeNull();
    expect(math?.videoUrl).toBe(catalogAssetUrl('memory-scenes/algorithms-house/math.mp4'));
    expect(dataStructureTopicMediaGallery('math', 'Math')).toEqual([]);
    expect(dataStructureTopicQuizMedia('math', 'Math')).toEqual([]);
    expect(hasTopicIntroMedia('math')).toBe(true);
    expect(hasTopicIntroMedia('math', 'algorithms')).toBe(true);

    const intervals = dataStructureTopicMedia('intervals', 'Intervals');
    expect(intervals?.sceneId).toBe('intervals');
    expect(intervals?.characterName).toBe('Link Lincoln');
    expect(intervals?.imageUrl).toBe(
      catalogAssetUrl('memory-scenes/algorithms-house/intervals.webp'),
    );
    expect(intervals?.gifUrl).toBeNull();
    expect(intervals?.videoUrl).toBe(
      catalogAssetUrl('memory-scenes/algorithms-house/intervals.mp4'),
    );
    expect(dataStructureTopicMediaGallery('intervals', 'Intervals')).toEqual([]);
    expect(dataStructureTopicQuizMedia('intervals', 'Intervals')).toEqual([]);
    expect(hasTopicIntroMedia('intervals')).toBe(true);
    expect(hasTopicIntroMedia('intervals', 'algorithms')).toBe(true);

    const go = dataStructureTopicMedia('golang-tiny', 'Go (Micro)');
    expect(go?.sceneId).toBe('golang-tiny');
    expect(go?.characterName).toBe('Gopher');
    expect(go?.imageUrl).toMatch(/\/catalog\/memory-scenes\/micro-coding\/.*\.webp$/);
    expect(go?.gifUrl).toBeNull();
    expect(go?.videoUrl).toMatch(/\/catalog\/memory-scenes\/micro-coding\/.*\.mp4$/);
    expect(hasTopicIntroMedia('golang-tiny')).toBe(true);
    expect(hasTopicIntroMedia('golang-tiny', 'golang-tiny')).toBe(true);

    const java = dataStructureTopicMedia('java-micro-coding', 'Java (Micro)');
    expect(java?.sceneId).toBe('java-micro-coding');
    expect(java?.characterName).toBe('Buffer');
    expect(java?.imageUrl).toMatch(/\/catalog\/memory-scenes\/micro-coding\/.*\.webp$/);
    expect(java?.gifUrl).toBeNull();
    expect(java?.videoUrl).toMatch(/\/catalog\/memory-scenes\/micro-coding\/.*\.mp4$/);
    expect(hasTopicIntroMedia('java-micro-coding')).toBe(true);

    const python = dataStructureTopicMedia('python-micro-coding', 'Python (Micro)');
    expect(python?.sceneId).toBe('python-micro-coding');
    expect(python?.characterName).toBe('Buffer');
    expect(python?.imageUrl).toMatch(/\/catalog\/memory-scenes\/micro-coding\/.*\.webp$/);
    expect(python?.gifUrl).toBeNull();
    expect(python?.videoUrl).toMatch(/\/catalog\/memory-scenes\/micro-coding\/.*\.mp4$/);
    expect(hasTopicIntroMedia('python-micro-coding')).toBe(true);

    expect(hasTopicIntroMedia('arrays')).toBe(true);
    expect(hasTopicIntroMedia('arrays', 'data-structures')).toBe(true);
    expect(hasTopicIntroMedia('graphs', 'algorithms')).toBe(true);
    expect(hasTopicIntroMedia('graphs', 'data-structures')).toBe(true);
    expect(hasTopicIntroMedia('interview-prep')).toBe(false);
  });

  it('gives every micro-coding course a still+video memory-room intro', () => {
    for (const courseId of MICRO_CODING_COURSE_IDS) {
      expect(hasTopicIntroMedia(courseId), courseId).toBe(true);
      const media = dataStructureTopicMedia(courseId, courseId);
      expect(media?.sceneId, courseId).toBe(courseId);
      expect(media?.imageUrl, courseId).toMatch(
        /\/catalog\/memory-scenes\/micro-coding\/.*\.webp$/,
      );
      expect(media?.gifUrl, courseId).toBeNull();
      expect(media?.videoUrl, courseId).toMatch(/\/catalog\/memory-scenes\/micro-coding\/.*\.mp4$/);
      expect(media?.characterName, courseId).toBeTruthy();
    }
  });

  it('exposes a gif when the cabin scene has one, keeping still+video otherwise', () => {
    const arrays = dataStructureTopicMedia('arrays', 'Arrays');
    expect(arrays?.gifUrl).toMatch(/\/catalog\/memory-scenes\/data-structures-cabin\/.*\.gif$/);
    expect(arrays?.videoUrl).toMatch(/\.mp4$/);

    const tries = dataStructureTopicMedia('tries', 'Tries');
    expect(tries?.gifUrl).toMatch(/\/catalog\/memory-scenes\/data-structures-cabin\/.*\.gif$/);
    expect(tries?.imageUrl).toMatch(/\.webp$/);
    expect(tries?.videoUrl).toMatch(/\.mp4$/);

    const database = dataStructureTopicMedia('database', 'Database');
    expect(database?.gifUrl).toBeNull();
    expect(database?.videoUrl).toMatch(/\.mp4$/);

    expect(dataStructureTopicMedia('heaps', 'Heaps')?.gifUrl).toMatch(/\.gif$/);
    expect(dataStructureTopicMedia('hash-maps', 'Hash Maps')?.gifUrl).toMatch(/\.gif$/);
    expect(dataStructureTopicMedia('strings', 'Strings')?.gifUrl).toMatch(/\.gif$/);
    expect(dataStructureTopicMedia('linked-lists', 'Linked Lists')?.gifUrl).toMatch(/\.gif$/);
    expect(dataStructureTopicMedia('stacks-queues', 'Stacks & Queues')?.gifUrl).toMatch(/\.gif$/);
    expect(dataStructureTopicMedia('trees', 'Trees')?.gifUrl).toMatch(/\.gif$/);
    expect(dataStructureTopicMedia('matrices', 'Matrices')?.gifUrl).toMatch(/\.gif$/);
  });

  it('exposes supplied gallery stills without the canonical cabin room art', () => {
    const strings = dataStructureTopicSuppliedMedia('strings', 'Strings');
    expect(strings).toHaveLength(3);
    expect(
      strings.every((entry) => entry.imageUrl.includes('/data-structures-cabin/gallery/')),
    ).toBe(true);
    expect(strings.map((entry) => entry.sceneId)).toEqual(['string', 'string', 'string']);

    expect(dataStructureTopicSuppliedMedia('tries', 'Tries')).toEqual([]);
    expect(dataStructureTopicSuppliedMedia('database', 'Database')).toEqual([]);
    expect(dataStructureTopicSuppliedMedia('design', 'Design')).toEqual([]);
    expect(dataStructureTopicSuppliedMedia('__proto__', 'Unsafe')).toEqual([]);
  });

  it('labels scenes for MCQ grain (Stack vs Queue, Hash table vs Set)', () => {
    expect(dataStructureSceneChoiceLabel('string')).toBe('String');
    expect(dataStructureSceneChoiceLabel('stack')).toBe('Stack');
    expect(dataStructureSceneChoiceLabel('queue')).toBe('Queue');
    expect(dataStructureSceneChoiceLabel('hash-table')).toBe('Hash table');
    expect(dataStructureSceneChoiceLabel('set')).toBe('Set');
    expect(dataStructureSceneChoiceLabel('binary-search-tree')).toBe('Tree');
    expect(allDataStructureSceneChoiceLabels()).toContain('String');
    expect(allDataStructureSceneChoiceLabels()).toContain('Trie');
  });

  it('names the intro guide character for each cabin scene', () => {
    expect(dataStructureTopicMedia('stacks-queues', 'Stacks & Queues')?.characterName).toBe('Tya');
    expect(dataStructureTopicMedia('arrays', 'Arrays')?.characterName).toBe('Link Lincoln');
    expect(dataStructureTopicMedia('strings', 'Strings')?.characterName).toBe('Buffer');
    expect(dataStructureTopicMedia('tries', 'Tries')?.characterName).toBe('Badger');
    expect(dataStructureTopicMedia('heaps', 'Heaps')?.characterName).toBe('GIGABYTE');
    expect(dataStructureTopicMedia('matrices', 'Matrices')?.characterName).toBe('Ben');
  });

  it('ships optional motion for topic intros and problem rooms', () => {
    for (const courseId of TOPIC_INTRO_COURSE_IDS) {
      const media = dataStructureTopicMedia(courseId, courseId);
      expect(media?.videoUrl, courseId).toMatch(/\/catalog\/.*\.mp4$/);
      expect(media?.imageUrl, courseId).toMatch(/\/catalog\/.*\.webp$/);
    }
    for (const courseId of DATA_STRUCTURE_TOPIC_COURSE_IDS) {
      const media = dataStructureTopicMedia(courseId, courseId);
      expect(media?.videoUrl, courseId).toMatch(/\/catalog\/.*\.mp4$/);
      expect(media?.imageUrl, courseId).toMatch(/\/catalog\/.*\.webp$/);
    }
    const [ownRoom] = problemMemoryRooms('task-scheduler', 'Task Scheduler');
    expect(ownRoom?.videoUrl).toMatch(/\/catalog\/.*\.mp4$/);
    expect(ownRoom?.imageUrl).toMatch(/\/catalog\/.*\.webp$/);
  });

  it('builds quiz media from canonical rooms, gallery metaphors, and alternatives', () => {
    const strings = dataStructureTopicQuizMedia('strings', 'Strings');
    // Canonical string room + 3 gallery metaphors; no string alternative still.
    expect(strings).toHaveLength(4);
    expect(strings[0]?.imageUrl).toMatch(/\/data-structures-cabin\/string(?:\.[^/]+)?\.webp$/);
    expect(strings.slice(1).every((e) => e.imageUrl.includes('/gallery/'))).toBe(true);

    const arrays = dataStructureTopicQuizMedia('arrays', 'Arrays');
    expect(arrays).toHaveLength(4); // canonical + 2 gallery + array-alt-01
    expect(arrays.some((e) => e.imageUrl.includes('/alternatives/array-alt-01'))).toBe(true);

    const tries = dataStructureTopicQuizMedia('tries', 'Tries');
    expect(tries).toHaveLength(2); // canonical + trie-alt-01
    expect(tries.some((e) => e.imageUrl.includes('/alternatives/trie-alt-01'))).toBe(true);

    const database = dataStructureTopicQuizMedia('database', 'Database');
    expect(database).toHaveLength(1);
    expect(database[0]?.imageUrl).toMatch(/\/data-structures-cabin\/database(?:\.[^/]+)?\.webp$/);

    expect(dataStructureTopicQuizMedia('golang-tiny', 'Go')).toEqual([]);
  });
});
