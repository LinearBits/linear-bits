import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { memoryRoomClimbKey } from './roomSpec';
import {
  BIG_O_NOTATION_ART,
  BIG_O_NOTATION_ORDER,
  bigONotationFromClimbCode,
} from './bigONotationArt';

const here = dirname(fileURLToPath(import.meta.url));

describe('Big O notation art', () => {
  it('ships an image for every Memory Room climb bucket', () => {
    expect(BIG_O_NOTATION_ORDER).toHaveLength(7);
    for (const notation of BIG_O_NOTATION_ORDER) {
      const path = join(
        here,
        '../../../public/assets/complexity-stairs',
        BIG_O_NOTATION_ART[notation].file,
      );
      expect(statSync(path).size, notation).toBeGreaterThan(0);
    }
  });

  // The room catalog lives in the ../linear-memory-language-oss checkout beside linear-bits.
  const roomsPath = join(
    here,
    '../../../../../linear-memory-language-oss/catalog/designed/problems/rooms.json',
  );

  it.skipIf(!existsSync(roomsPath))(
    'uses the linear scene for the authored unsorted Two Sum room',
    () => {
      const rooms = JSON.parse(readFileSync(roomsPath, 'utf8')) as Array<{
        id: string;
        climb: { complexity: string };
      }>;
      const twoSum = rooms.find((room) => room.id === 'prep-arrays-two-sum');
      expect(twoSum).toBeDefined();
      const notation = memoryRoomClimbKey(twoSum?.climb.complexity);
      expect(notation).toBe('O(n)');
      expect(bigONotationFromClimbCode(`worst case ${notation} — one pass`)).toBe('O(n)');
      expect(BIG_O_NOTATION_ART[notation].file).toBe('professor-quest-o-n-platforms.webp');
    },
  );

  it('reads a whole notation rather than the linear prefix of O(n log n)', () => {
    expect(bigONotationFromClimbCode('worst case O(n log n) — sorting')).toBe('O(n log n)');
    expect(bigONotationFromClimbCode('a legacy climb without a bucket')).toBeNull();
  });
});
