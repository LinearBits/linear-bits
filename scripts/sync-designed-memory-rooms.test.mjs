import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { after, describe, it } from 'node:test';
import {
  assertFinalRoomSet,
  assertRetiredRoomSourcesAbsent,
  assertSourceImageCoverage,
  alternateRoomDescriptors,
  buildProblemRoomAssets,
  buildPublishedRoomMetadata,
  buildReviewedVisualCueMetadata,
  buildRuntimeSelectionIndex,
  buildSelection,
  buildSelectionPolicy,
  isGoogleRoomApproved,
  isVisualCuePublicationApproved,
  normalizePublishedRoomMetadata,
  retiredRoomIds,
  selectApprovedAlternates,
  validateMetadataAssetIndex,
  writableRoomAssets,
} from './sync-designed-memory-rooms.mjs';

const require = createRequire(import.meta.url);
const sharp = require('sharp');
const temporaryRoots = [];
const alternateMethods = JSON.parse(readFileSync(new URL('../web/src/content/memoryRoomAlternateMethods.json', import.meta.url)));
const selectionUrl = existsSync(new URL('../packages/shared/src/assets/problem-room-selections.json', import.meta.url))
  ? new URL('../packages/shared/src/assets/problem-room-selections.json', import.meta.url)
  : new URL('../node_modules/@linearbits/shared/dist/assets/problem-room-selections.json', import.meta.url);
const publishedSelections = JSON.parse(readFileSync(selectionUrl));

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function visualCueReviewManifest(workstation, imageSource, promptSource, overrides = {}) {
  return {
    schemaVersion: 1,
    contract: {
      defaultPublicationState: 'excluded',
      publishableState: 'approved',
      expectedSources: 1,
    },
    reviews: {
      example: {
        roomId: 'example',
        imagePath: path.relative(workstation, imageSource).split(path.sep).join('/'),
        promptPath: path.relative(workstation, promptSource).split(path.sep).join('/'),
        imageSha256: sha256(readFileSync(imageSource)),
        promptSha256: sha256(readFileSync(promptSource)),
        grammarVersion: 'v2.2',
        state: 'approved',
        metadata: {
          mnemonic: 'Compare both pointer values.',
          enrichment: 'The reviewed cue shows the live comparison.',
        },
        ...overrides,
      },
    },
  };
}

function roomMetadata(extension = false) {
  return {
    setting: { id: 'pantry-run', structure: 'Array / list' },
    techniques: {
      pattern: 'Opposing two pointers',
      beacons: [{ id: 'long-arms', meaning: 'Pointers begin at opposite ends.' }],
      modifiers: ['sorted input'],
    },
    characters: [{ id: 'ness', roles: ['performer', 'cast'] }],
    props: [
      { id: 'numbered-jars', meaning: 'The sorted values.' },
      { id: 'target-balance', meaning: 'The target sum.' },
    ],
    channels: {
      difficulty: 'Easy',
      complexity: 'O(n)',
      trap: 'Do not discard the sorted order.',
    },
    mnemonic: 'Move the pointer whose value can repair the sum.',
    solutionCue: 'Compare the end values and move only the end that can repair the sum.',
    ...(extension
      ? { enrichment: 'The wider room exposes both pointer endpoints and the target.' }
      : {}),
  };
}

function asset(overrides = {}) {
  const logicalPath = overrides.logicalPath || 'memory-scenes/problems/arrays/example.webp';
  const digest = overrides.sha256 || 'a'.repeat(64);
  const role = overrides.role || 'parent';
  return {
    role,
    roomId: 'problem',
    logicalPath,
    target: `/target/${logicalPath}`,
    bytes: Buffer.from('room'),
    entry: {
      key: `${logicalPath.slice(0, -5)}.${digest.slice(0, 12)}.webp`,
      sha256: digest,
      bytes: 4,
      width: 1376,
      height: 768,
    },
    metadata: roomMetadata(role === 'extension'),
    ...overrides,
  };
}

function roomAssets(extension = true, visualCue = false) {
  const problem = {
    id: 'example',
    title: 'Example',
    course: { id: 'arrays' },
    memoryRoom: { hero: 'arrays/example' },
  };
  const parent = asset();
  const extended = extension
    ? asset({
        role: 'extension',
        roomId: 'problem-extended',
        logicalPath: 'memory-scenes/problems/arrays/example/extended.webp',
        sha256: 'b'.repeat(64),
      })
    : null;
  const cue = visualCue
    ? asset({
        role: 'extension',
        roomId: 'problem-visual-cue',
        logicalPath: 'memory-scenes/problems/arrays/example/visual-cue.webp',
        sha256: 'c'.repeat(64),
      })
    : null;
  return { problem, parent, extension: extended, visualCue: cue };
}

after(() => {
  for (const root of temporaryRoots) rmSync(root, { recursive: true, force: true });
});

describe('Designed-Asset room sync contract', () => {
  it('publishes distinct method metadata for every Design implementation alternate', () => {
    const alternates = publishedSelections.selections.flatMap((selection) =>
      selection.publishedRooms.filter((room) => room.roomId.startsWith('problem-alternate-implementation-v3')));
    assert.equal(alternates.length, 21);
    for (const room of alternates) {
      const method = alternateMethods[room.logicalPath];
      assert.ok(method, `Missing method for ${room.logicalPath}`);
      assert.equal(room.metadata.techniques.pattern, method.name);
      assert.equal(room.metadata.channels.complexity, method.complexity);
      assert.equal(room.metadata.solutionCue, method.code);
      assert.equal(room.metadata.channels.trap, method.trap);
    }
  });
  it('rejects a retired source image if it is restored', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'retired-room-'));
    temporaryRoots.push(root);
    const sourceImagePath = 'problems/pantry-run/long-arms/example/variants/room-visual-cue-v2.6.png';
    const manifest = {
      schemaVersion: 1,
      rooms: [{ itemId: 'example', roomId: 'problem-alternate-visual-cue-v2-6', sourceImagePath }],
    };
    assert.equal(retiredRoomIds(manifest).size, 1);
    assert.doesNotThrow(() => assertRetiredRoomSourcesAbsent(manifest, root));
    mkdirSync(path.dirname(path.join(root, sourceImagePath)), { recursive: true });
    writeFileSync(path.join(root, sourceImagePath), 'restored');
    assert.throws(() => assertRetiredRoomSourcesAbsent(manifest, root), /Retired room source was restored/);
  });

  it('whitelists only the parent and extended room and selects the extension', () => {
    const selection = buildSelection(roomAssets());

    assert.equal(selection.selectedRoomId, 'problem-extended');
    assert.equal(selection.selectedVariant, 'extended');
    assert.equal(
      selection.selectedLogicalPath,
      'memory-scenes/problems/arrays/example/extended.webp',
    );
    assert.notEqual(selection.selectedLogicalPath, selection.canonicalLogicalPath);
    assert.deepEqual(selection.roomLogicalPaths, [
      'memory-scenes/problems/arrays/example.webp',
      'memory-scenes/problems/arrays/example/extended.webp',
    ]);
    assert.deepEqual(selection.publishedRooms, [
      {
        role: 'parent',
        roomId: 'problem',
        logicalPath: 'memory-scenes/problems/arrays/example.webp',
        assetKey: `memory-scenes/problems/arrays/example.${'a'.repeat(12)}.webp`,
        sha256: 'a'.repeat(64),
        dimensions: { width: 1376, height: 768 },
        metadata: roomMetadata(),
      },
      {
        role: 'extension',
        roomId: 'problem-extended',
        logicalPath: 'memory-scenes/problems/arrays/example/extended.webp',
        assetKey: `memory-scenes/problems/arrays/example/extended.${'b'.repeat(12)}.webp`,
        sha256: 'b'.repeat(64),
        dimensions: { width: 1376, height: 768 },
        metadata: roomMetadata(true),
      },
    ]);
  });

  it('selects an optional visual cue first while preserving parent and extended pages', () => {
    const policy = buildSelectionPolicy([roomAssets(true, true)]);
    const selection = policy.selections[0];

    assert.equal(selection.selectedRoomId, 'problem-visual-cue');
    assert.equal(selection.selectedVariant, 'visual-cue');
    assert.equal(
      selection.selectedLogicalPath,
      'memory-scenes/problems/arrays/example/visual-cue.webp',
    );
    assert.deepEqual(
      selection.publishedRooms.map(({ role, roomId, logicalPath }) => [role, roomId, logicalPath]),
      [
        [
          'extension',
          'problem-visual-cue',
          'memory-scenes/problems/arrays/example/visual-cue.webp',
        ],
        ['parent', 'problem', 'memory-scenes/problems/arrays/example.webp'],
        ['extension', 'problem-extended', 'memory-scenes/problems/arrays/example/extended.webp'],
      ],
    );
    assert.equal(policy.scope.visualCueRoomsPublished, 1);
    assert.equal(policy.scope.roomsPublished, 3);
    assert.equal(policy.scope.problemsWithTwoPublishedRooms, 0);
    assert.equal(policy.scope.problemsWithThreePublishedRooms, 1);
  });

  it('gives a reviewed visual cue its own mnemonic and enrichment', () => {
    const extended = roomMetadata(true);
    const cue = buildReviewedVisualCueMetadata(extended, {
      metadata: {
        mnemonic: '  Choose the smaller front. ',
        enrichment: '  Only one copy of each value appears. ',
      },
    });
    assert.equal(cue.mnemonic, 'Choose the smaller front.');
    assert.equal(cue.enrichment, 'Only one copy of each value appears.');
    assert.equal(extended.mnemonic, 'Move the pointer whose value can repair the sum.');
    assert.equal(extended.enrichment, 'The wider room exposes both pointer endpoints and the target.');
    assert.throws(
      () => buildReviewedVisualCueMetadata(extended, { metadata: { mnemonic: 'Only a mnemonic' } }),
      /requires reviewed mnemonic and enrichment/,
    );
  });

  it('adds a reviewed Google room without changing the chosen room', () => {
    const set = roomAssets(true, true);
    set.google = asset({
      role: 'extension',
      roomId: 'problem-google-enhanced',
      logicalPath: 'memory-scenes/problems/arrays/example/google-enhanced.webp',
      sha256: 'd'.repeat(64),
    });
    const policy = buildSelectionPolicy([set]);
    assert.equal(policy.selections[0].selectedRoomId, 'problem-visual-cue');
    assert.deepEqual(policy.selections[0].publishedRooms.map((room) => room.roomId), [
      'problem-visual-cue', 'problem', 'problem-extended', 'problem-google-enhanced',
    ]);
    assert.equal(policy.scope.googleRoomsPublished, 1);
    assert.equal(policy.scope.roomsPublished, 4);
    assert.deepEqual(writableRoomAssets([set], { additiveVisualCues: true }).map((a) => a.roomId), [
      'problem-visual-cue', 'problem-google-enhanced',
    ]);
  });

  it('writes alternates during an additive refresh without dropping refreshed parent rooms', () => {
    const set = roomAssets(true, true);
    set.alternates = [asset({
      role: 'extension',
      roomId: 'problem-alternate-reference',
      logicalPath: 'memory-scenes/problems/arrays/example/alternate/reference.webp',
      sha256: 'e'.repeat(64),
    })];
    assert.deepEqual(writableRoomAssets([set], { additiveVisualCues: true }).map((entry) => entry.roomId), [
      'problem-visual-cue', 'problem-alternate-reference',
    ]);
    assert.deepEqual(writableRoomAssets([set], {
      additiveVisualCues: true,
      refreshRoomIds: new Set(['example']),
    }).map((entry) => entry.roomId), [
      'problem', 'problem-extended', 'problem-visual-cue', 'problem-alternate-reference',
    ]);
  });

  it('excludes a Google draft if its source changes after review', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'google-room-review-'));
    temporaryRoots.push(dir);
    const original = path.join(dir, 'room.png');
    const image = path.join(dir, 'enhanced.png');
    const prompt = path.join(dir, 'prompt.md');
    const recordPath = path.join(dir, 'record.json');
    writeFileSync(original, 'original');
    writeFileSync(image, 'new painting');
    writeFileSync(prompt, '# Google enhanced Memory Room\n\nauthored prompt\n');
    writeFileSync(recordPath, JSON.stringify({
      itemId: 'example', project: 'linearpad-196120', publication: 'approved',
      referenceSha256: sha256(readFileSync(original)),
      imageSha256: sha256(readFileSync(image)),
      promptSha256: sha256(Buffer.from('authored prompt')),
    }));
    assert.equal(isGoogleRoomApproved('example', original, image, prompt, recordPath), true);
    writeFileSync(image, 'changed image');
    assert.equal(isGoogleRoomApproved('example', original, image, prompt, recordPath), false);
  });

  it('emits a compact runtime index with the selected room and parent preserved', () => {
    const policy = buildSelectionPolicy([roomAssets()]);

    assert.deepEqual(buildRuntimeSelectionIndex(policy), {
      schemaVersion: 1,
      selections: [
        [
          'example',
          'problem-extended',
          [
            ['parent', 'problem', 'memory-scenes/problems/arrays/example.webp'],
            [
              'extension',
              'problem-extended',
              'memory-scenes/problems/arrays/example/extended.webp',
            ],
          ],
        ],
      ],
    });
  });

  it('normalizes semantic metadata without retaining empty or duplicate labels', () => {
    assert.deepEqual(
      normalizePublishedRoomMetadata(
        {
          setting: { id: ' workshop-bench ', structure: ' Ordered work surface ' },
          techniques: {
            pattern: ' Binary search and sweep ',
            beacons: [
              { id: 'magnifier', meaning: 'Find the boundary.' },
              { id: 'long-arms', meaning: 'Sweep inward.' },
            ],
            modifiers: [' Sorted input ', 'Sorted input', ''],
          },
          characters: [
            { id: ' tya ', roles: ['performer', 'cast', 'performer'] },
            { id: 'ben', roles: ['support'] },
          ],
          props: [
            { id: 'target-dial', meaning: 'The target.' },
            { id: 'target-rail', meaning: 'The search range.' },
          ],
          channels: {
            difficulty: ' Hard ',
            complexity: ' O(n log n) ',
            trap: '  Greedy local choice ',
          },
          mnemonic: '  Sort, then sweep. ',
          solutionCue: '  Sort the starts, then search each boundary. ',
          enrichment: '  The extension shows the full decision path. ',
        },
        'extension',
      ),
      {
        setting: { id: 'workshop-bench', structure: 'Ordered work surface' },
        techniques: {
          pattern: 'Binary search and sweep',
          beacons: [
            { id: 'magnifier', meaning: 'Find the boundary.' },
            { id: 'long-arms', meaning: 'Sweep inward.' },
          ],
          modifiers: ['Sorted input'],
        },
        characters: [
          { id: 'tya', roles: ['performer', 'cast'] },
          { id: 'ben', roles: ['support'] },
        ],
        props: [
          { id: 'target-dial', meaning: 'The target.' },
          { id: 'target-rail', meaning: 'The search range.' },
        ],
        channels: {
          difficulty: 'Hard',
          complexity: 'O(n log n)',
          trap: 'Greedy local choice',
        },
        mnemonic: 'Sort, then sweep.',
        solutionCue: 'Sort the starts, then search each boundary.',
        enrichment: 'The extension shows the full decision path.',
      },
    );
  });

  it('rejects incomplete or non-semantic metadata shapes', () => {
    assert.throws(
      () => normalizePublishedRoomMetadata({ ...roomMetadata(), techniques: 'Sweep' }, 'parent'),
      /techniques to be an object/,
    );
    assert.throws(
      () => normalizePublishedRoomMetadata({ ...roomMetadata(), mnemonic: ' ' }, 'parent'),
      /non-empty mnemonic/,
    );
    assert.throws(
      () => normalizePublishedRoomMetadata(roomMetadata(true), 'parent'),
      /enrichment only on extensions/,
    );
  });

  it('derives audited semantic metadata from room sources and the reviewed extension registry', () => {
    const assetIndex = {
      settings: [{ id: 'pantry-run', structure: 'Array / list' }],
      beacons: [
        { id: 'big-head', meaning: 'Retained dynamic-programming table direction.' },
        { id: 'magnifier', meaning: 'Search a monotone boundary.' },
      ],
      characters: ['ben', 'prof-quest', 'ness', 'buffer', 'mr-null', 'tya'].map((id) => ({ id })),
      props: [{ id: 'target-dial', idea: 'The target value used by the comparison.' }],
    };
    const problem = {
      id: 'example',
      difficulty: 'Hard',
      pattern: 'Binary search over a retained table',
      summary: 'Fallback summary',
    };
    const room = {
      id: 'example',
      setting: 'pantry-run',
      kit: 'big-head',
      anchor: { owner: 'ben', beacon: null, performer: 'quest + ness' },
      support: [{ owner: 'buffer', beacon: 'magnifier', performer: 'null' }],
      cast: ['ben', 'tya'],
      witness: { human: 'ness' },
      null_marker: { where: 'door' },
      props: [{ id: 'target-dial' }],
      modifiers: [{ name: 'sorted input' }],
      climb: { complexity: 'O(n log n)' },
      trap: 'Do not scan every candidate.',
      turn: 'search the retained boundary',
      probe: { means: 'Build the table, then binary-search the compatible boundary.' },
    };
    const registry = {
      review: {
        state: 'approved',
        mnemonic: { status: 'pass', notes: 'Build first, then search the boundary.' },
        enrichment: {
          status: 'pass',
          notes: 'The wider view exposes the full table and boundary.',
        },
      },
    };

    assert.doesNotThrow(() => validateMetadataAssetIndex(assetIndex));
    const parent = buildPublishedRoomMetadata(problem, room, assetIndex, registry, 'parent', {
      strict: true,
    });
    const extension = buildPublishedRoomMetadata(problem, room, assetIndex, registry, 'extension', {
      strict: true,
    });

    assert.deepEqual(parent.characters, [
      { id: 'ben', roles: ['owner', 'cast'] },
      { id: 'prof-quest', roles: ['performer'] },
      { id: 'ness', roles: ['performer', 'witness'] },
      { id: 'buffer', roles: ['support'] },
      { id: 'mr-null', roles: ['support', 'null-marker'] },
      { id: 'tya', roles: ['cast'] },
    ]);
    assert.deepEqual(parent.techniques, {
      pattern: 'Binary search over a retained table',
      beacons: [
        { id: 'big-head', meaning: 'Retained dynamic-programming table direction.' },
        { id: 'magnifier', meaning: 'Search a monotone boundary.' },
      ],
      modifiers: ['sorted input'],
    });
    assert.deepEqual(parent.props, [
      { id: 'target-dial', meaning: 'The target value used by the comparison.' },
    ]);
    assert.equal('enrichment' in parent, false);
    assert.equal(extension.enrichment, 'The wider view exposes the full table and boundary.');
    assert.equal(extension.solutionCue, room.probe.means);
    const currentRoom = buildPublishedRoomMetadata(problem, {
      ...room,
      climb: undefined,
      danger: { complexity: 'O(m·n)' },
    }, assetIndex, registry, 'extension', { strict: true });
    assert.equal(currentRoom.channels.complexity, 'O(m·n)');
  });

  it('reports partial generation progress without inventing an extended asset', () => {
    const policy = buildSelectionPolicy([roomAssets(false)], {
      reviewedAt: '2026-08-21',
      sourceInventoryGeneratedAt: 'inventory-time',
    });

    assert.equal(policy.schemaVersion, 2);
    assert.deepEqual(policy.scope, {
      problemsAssigned: 1,
      parentRoomsPublished: 1,
      extendedRoomsPublished: 0,
      visualCueRoomsPublished: 0,
      roomsPublished: 1,
      alternateRoomsPublished: 0,
      problemsWithTwoPublishedRooms: 0,
      problemsWithThreePublishedRooms: 0,
      problemsPendingExtendedRoom: 1,
      roomlessProblems: 0,
      finalComplete: false,
    });
    assert.equal(policy.selections[0].publishedRooms.length, 1);
    assert.deepEqual(policy.selections[0].roomLogicalPaths, [
      'memory-scenes/problems/arrays/example.webp',
    ]);
    assert.equal(policy.selections[0].selectedRoomId, 'problem');
  });

  it('publishes only the selected parent scene for Two Sum', () => {
    const assets = roomAssets(false);
    assets.problem = { ...assets.problem, id: 'prep-arrays-two-sum' };
    const policy = buildSelectionPolicy([assets]);
    assert.equal(policy.scope.problemsPendingExtendedRoom, 0);
    assert.equal(policy.scope.alternateRoomsPublished, 0);
    assert.equal(policy.selections[0].selectedRoomId, 'problem');
    assert.equal(policy.selections[0].selectedVariant, null);
    assert.deepEqual(policy.selections[0].publishedRooms.map(({ roomId }) => roomId),
      ['problem']);
  });

  it('discovers every alternate PNG and rejects an unlinked source image', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'room-inventory-'));
    temporaryRoots.push(root);
    const roomRoot = path.join(root, 'problems', 'setting', 'kit', 'example');
    mkdirSync(path.join(roomRoot, 'variants'), { recursive: true });
    const parent = path.join(roomRoot, 'room.png');
    const reference = path.join(roomRoot, 'variants', 'reference-google-enhanced.png');
    writeFileSync(parent, 'parent');
    writeFileSync(reference, 'reference');
    const alternates = alternateRoomDescriptors(roomRoot, 'arrays/example', root, new Set([parent]));
    assert.equal(alternates.length, 1);
    assert.equal(alternates[0].roomId, 'problem-alternate-reference-google-enhanced');
    const set = { problem: { id: 'example' }, parent: { source: parent }, alternates: [] };
    assert.throws(() => assertSourceImageCoverage([set], root), /1 unpublished/);
    set.alternates = alternates;
    assert.equal(assertSourceImageCoverage([set], root), 2);
  });

  it('keeps an unapproved alternate out of the published room set', () => {
    const published = { source: '/rooms/selected.png', roomId: 'problem-alternate-selected' };
    const candidate = { source: '/rooms/candidate.png', roomId: 'problem-alternate-candidate' };
    const result = selectApprovedAlternates([published, candidate], new Set([published.source]));
    assert.deepEqual(result.approved, [published]);
    assert.deepEqual(result.drafts, [candidate]);
  });

  it('requires every extended room in strict/final mode', () => {
    const complete = Array.from({ length: 381 }, (_, index) => {
      const value = roomAssets();
      value.problem = { ...value.problem, id: `example-${index}` };
      return value;
    });
    const incomplete = complete.map((value, index) =>
      index === 380 ? { ...value, extension: null } : value,
    );

    assert.throws(
      () => assertFinalRoomSet(incomplete),
      /1 unapproved omissions: example-380\/problem-extended/,
    );
    assert.throws(
      () => assertFinalRoomSet([roomAssets()]),
      /requires 381 problems; found 1/,
    );
    assert.doesNotThrow(() => assertFinalRoomSet(complete));
  });

  it('keeps a fully retired problem in the policy without selecting another room', () => {
    const roomless = roomAssets();
    roomless.problem = { ...roomless.problem, id: 'imp-60-coin-change-ii' };
    roomless.canonicalLogicalPath = 'memory-scenes/problems/dynamic-programming/coin-change-ii.webp';
    roomless.parent = null;
    roomless.extension = null;
    const retired = new Set([
      'imp-60-coin-change-ii/problem',
      'imp-60-coin-change-ii/problem-extended',
    ]);
    const selection = buildSelection(roomless);
    assert.equal(selection.selectedRoomId, null);
    assert.deepEqual(selection.publishedRooms, []);
    assert.deepEqual(selection.roomLogicalPaths, []);
    const policy = buildSelectionPolicy([roomless], { retiredRoomIds: retired });
    assert.equal(policy.scope.roomlessProblems, 1);
    assert.equal(policy.scope.finalComplete, true);

    const complete = Array.from({ length: 380 }, (_, index) => {
      const value = roomAssets();
      value.problem = { ...value.problem, id: `example-${index}` };
      return value;
    });
    assert.doesNotThrow(() => assertFinalRoomSet([...complete, roomless], retired));
    assert.throws(() => assertFinalRoomSet([...complete, roomless]), /unapproved omissions/);
  });

  it('maps the source extension to the nested extended logical path', async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'designed-room-sync-'));
    temporaryRoots.push(root);
    const workstation = path.join(root, 'workstation');
    const targetRoot = path.join(root, 'target');
    const roomRoot = path.join(workstation, 'problems', 'setting', 'kit', 'example');
    const visualCueSource = path.join(roomRoot, 'variants/room-visual-cue.png');
    const visualCuePromptSource = path.join(roomRoot, 'variants/prompt-visual-cue.md');
    mkdirSync(path.join(roomRoot, 'variants'), { recursive: true });
    const pixels = {
      create: {
        width: 1376,
        height: 768,
        channels: 3,
        background: { r: 32, g: 64, b: 96 },
      },
    };
    await sharp(pixels).png().toFile(path.join(roomRoot, 'room.png'));
    await sharp({
      create: {
        ...pixels.create,
        background: { r: 96, g: 64, b: 32 },
      },
    })
      .png()
      .toFile(path.join(roomRoot, 'variants/room-extended.png'));
    await sharp({
      create: {
        ...pixels.create,
        background: { r: 64, g: 96, b: 32 },
      },
    })
      .png()
      .toFile(visualCueSource);
    writeFileSync(visualCuePromptSource, '# Reviewed visual cue\n');
    const approvedReviews = visualCueReviewManifest(
      workstation,
      visualCueSource,
      visualCuePromptSource,
    );

    assert.equal(
      isVisualCuePublicationApproved(
        'example',
        visualCueSource,
        visualCuePromptSource,
        workstation,
        undefined,
      ),
      false,
    );
    assert.equal(
      isVisualCuePublicationApproved(
        'example',
        visualCueSource,
        visualCuePromptSource,
        workstation,
        visualCueReviewManifest(workstation, visualCueSource, visualCuePromptSource, {
          state: 'rejected',
          reviewState: 'approved',
        }),
      ),
      false,
    );
    assert.equal(
      isVisualCuePublicationApproved(
        'example',
        visualCueSource,
        visualCuePromptSource,
        workstation,
        visualCueReviewManifest(workstation, visualCueSource, visualCuePromptSource, {
          state: 'rejected',
        }),
      ),
      false,
    );
    assert.equal(
      isVisualCuePublicationApproved(
        'example',
        visualCueSource,
        visualCuePromptSource,
        workstation,
        visualCueReviewManifest(workstation, visualCueSource, visualCuePromptSource, {
          imageSha256: '0'.repeat(64),
        }),
      ),
      false,
    );
    assert.equal(
      isVisualCuePublicationApproved(
        'example',
        visualCueSource,
        visualCuePromptSource,
        workstation,
        visualCueReviewManifest(workstation, visualCueSource, visualCuePromptSource, {
          promptSha256: '0'.repeat(64),
        }),
      ),
      false,
    );
    assert.equal(
      isVisualCuePublicationApproved(
        'example',
        visualCueSource,
        visualCuePromptSource,
        workstation,
        visualCueReviewManifest(workstation, visualCueSource, visualCuePromptSource, {
          metadata: { mnemonic: 'Missing enrichment' },
        }),
      ),
      false,
    );
    assert.equal(
      isVisualCuePublicationApproved(
        'example',
        visualCueSource,
        visualCuePromptSource,
        workstation,
        approvedReviews,
      ),
      true,
    );
    assert.equal(
      isVisualCuePublicationApproved(
        'example',
        visualCueSource,
        visualCuePromptSource,
        workstation,
        visualCueReviewManifest(workstation, visualCueSource, visualCuePromptSource, {
          grammarVersion: 'v2.6',
        }),
      ),
      true,
    );
    assert.equal(
      isVisualCuePublicationApproved(
        'example',
        visualCueSource,
        visualCuePromptSource,
        workstation,
        visualCueReviewManifest(workstation, visualCueSource, visualCuePromptSource, {
          grammarVersion: 'v2.15',
        }),
      ),
      true,
    );
    const humanInferenceReview = visualCueReviewManifest(
      workstation, visualCueSource, visualCuePromptSource,
      {
        grammarVersion: 'v3.1',
        metadata: {
          mnemonic: 'Release only the free letter.',
          enrichment: 'The w wheel frees e after its outgoing edge is removed.',
          characters: [{ id: 'gigabyte', roles: ['owner'] }],
        },
      },
    );
    assert.equal(
      isVisualCuePublicationApproved(
        'example', visualCueSource, visualCuePromptSource, workstation, humanInferenceReview,
      ),
      true,
    );
    assert.deepEqual(
      buildReviewedVisualCueMetadata(roomMetadata(true), humanInferenceReview.reviews.example).characters,
      [{ id: 'gigabyte', roles: ['owner'] }],
    );
    assert.equal(
      isVisualCuePublicationApproved(
        'example',
        visualCueSource,
        visualCuePromptSource,
        workstation,
        visualCueReviewManifest(workstation, visualCueSource, visualCuePromptSource, {
          grammarVersion: 'v2.5',
        }),
      ),
      false,
    );

    const result = await buildProblemRoomAssets(
      {
        id: 'example',
        title: 'Example',
        course: { id: 'arrays' },
        memoryRoom: { hero: 'arrays/example' },
      },
      { id: 'example', setting: 'setting', kit: 'kit' },
      { workstation, targetRoot, visualCueReviewManifest: approvedReviews },
    );

    assert.equal(result.parent.roomId, 'problem');
    assert.equal(result.parent.logicalPath, 'memory-scenes/problems/arrays/example.webp');
    assert.equal(result.extension.roomId, 'problem-extended');
    assert.equal(
      result.extension.logicalPath,
      'memory-scenes/problems/arrays/example/extended.webp',
    );
    assert.equal(result.extension.target, path.join(targetRoot, 'arrays/example/extended.webp'));
    assert.equal(result.extension.entry.width, 1376);
    assert.equal(result.extension.entry.height, 768);
    assert.equal(result.visualCue.roomId, 'problem-visual-cue');
    assert.equal(
      result.visualCue.logicalPath,
      'memory-scenes/problems/arrays/example/visual-cue.webp',
    );
    assert.equal(result.visualCue.target, path.join(targetRoot, 'arrays/example/visual-cue.webp'));
    assert.equal(result.visualCue.entry.width, 1376);
    assert.equal(result.visualCue.entry.height, 768);

    await assert.rejects(
      () => buildProblemRoomAssets(
        {
          id: 'example', title: 'Example', course: { id: 'arrays' },
          memoryRoom: { hero: 'arrays/example' },
        },
        { id: 'example', setting: 'setting', kit: 'kit' },
        { workstation, targetRoot, visualCueReviewManifest: visualCueReviewManifest(
          workstation, visualCueSource, visualCuePromptSource, { imageSha256: '0'.repeat(64) },
        ) },
      ),
      /Approved visual cue source does not match its review: example/,
    );

    const replacementSource = path.join(roomRoot, 'variants/room-visual-cue-v2.6.png');
    const replacementPrompt = path.join(roomRoot, 'variants/prompt-visual-cue-v2.6.md');
    await sharp({
      create: { ...pixels.create, background: { r: 32, g: 96, b: 64 } },
    }).png().toFile(replacementSource);
    writeFileSync(replacementPrompt, '# Reviewed replacement visual cue\n');
    const replacementReviews = visualCueReviewManifest(
      workstation,
      visualCueSource,
      visualCuePromptSource,
      { state: 'rejected' },
    );
    replacementReviews.reviews.example.replacement = visualCueReviewManifest(
      workstation,
      replacementSource,
      replacementPrompt,
      { grammarVersion: 'v2.6' },
    ).reviews.example;
    replacementReviews.contract.expectedSources = 2;
    assert.equal(isVisualCuePublicationApproved(
      'example', replacementSource, replacementPrompt, workstation, replacementReviews,
    ), true);
    assert.equal(isVisualCuePublicationApproved(
      'example', visualCueSource, visualCuePromptSource, workstation, replacementReviews,
    ), false);
    const replaced = await buildProblemRoomAssets(
      {
        id: 'example', title: 'Example', course: { id: 'arrays' },
        memoryRoom: { hero: 'arrays/example' },
      },
      { id: 'example', setting: 'setting', kit: 'kit' },
      { workstation, targetRoot, visualCueReviewManifest: replacementReviews },
    );
    assert.equal(replaced.visualCue.entry.sha256, sha256(replaced.visualCue.bytes));
    assert.notEqual(replaced.visualCue.entry.sha256, result.visualCue.entry.sha256);

    const correctedSource = path.join(roomRoot, 'variants/room-visual-cue-example-fixed.png');
    const correctedPrompt = path.join(roomRoot, 'variants/prompt-visual-cue-example-fixed.md');
    await sharp({
      create: { ...pixels.create, background: { r: 72, g: 88, b: 120 } },
    }).png().toFile(correctedSource);
    writeFileSync(correctedPrompt, '# Reviewed example correction\n');
    replacementReviews.reviews.example.replacement = visualCueReviewManifest(
      workstation,
      correctedSource,
      correctedPrompt,
      { grammarVersion: 'v2.6' },
    ).reviews.example;
    const corrected = await buildProblemRoomAssets(
      {
        id: 'example', title: 'Example', course: { id: 'arrays' },
        memoryRoom: { hero: 'arrays/example' },
      },
      { id: 'example', setting: 'setting', kit: 'kit' },
      { workstation, targetRoot, visualCueReviewManifest: replacementReviews },
    );
    assert.equal(corrected.visualCue.entry.sha256, sha256(corrected.visualCue.bytes));
    assert.notEqual(corrected.visualCue.entry.sha256, replaced.visualCue.entry.sha256);
  });

  it('preserves existing target WebPs and writes only the additive visual cue', async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'designed-room-additive-cue-'));
    temporaryRoots.push(root);
    const workstation = path.join(root, 'workstation');
    const targetRoot = path.join(root, 'target');
    const roomRoot = path.join(workstation, 'problems', 'setting', 'kit', 'example');
    const visualCueSource = path.join(roomRoot, 'variants/room-visual-cue.png');
    const visualCuePromptSource = path.join(roomRoot, 'variants/prompt-visual-cue.md');
    const parentTarget = path.join(targetRoot, 'arrays/example.webp');
    const extendedTarget = path.join(targetRoot, 'arrays/example/extended.webp');
    mkdirSync(path.join(roomRoot, 'variants'), { recursive: true });
    mkdirSync(path.dirname(parentTarget), { recursive: true });
    mkdirSync(path.dirname(extendedTarget), { recursive: true });

    const plate = (background) => ({
      create: { width: 1376, height: 768, channels: 3, background },
    });
    await sharp(plate({ r: 12, g: 34, b: 56 }))
      .webp({ quality: 81 })
      .toFile(parentTarget);
    await sharp(plate({ r: 65, g: 43, b: 21 }))
      .webp({ quality: 83 })
      .toFile(extendedTarget);
    await sharp(plate({ r: 78, g: 90, b: 12 }))
      .png()
      .toFile(visualCueSource);
    writeFileSync(visualCuePromptSource, '# Reviewed visual cue\n');
    const parentBefore = readFileSync(parentTarget);
    const extendedBefore = readFileSync(extendedTarget);

    const result = await buildProblemRoomAssets(
      {
        id: 'example',
        title: 'Example',
        course: { id: 'arrays' },
        memoryRoom: { hero: 'arrays/example' },
      },
      { id: 'example', setting: 'setting', kit: 'kit' },
      {
        workstation,
        targetRoot,
        additiveVisualCues: true,
        visualCueReviewManifest: visualCueReviewManifest(
          workstation,
          visualCueSource,
          visualCuePromptSource,
        ),
      },
    );
    result.parent.metadata = roomMetadata();
    result.extension.metadata = roomMetadata(true);
    result.visualCue.metadata = roomMetadata(true);

    assert.deepEqual(result.parent.bytes, parentBefore);
    assert.deepEqual(result.extension.bytes, extendedBefore);
    assert.deepEqual(
      buildSelection(result).publishedRooms.map((room) => room.roomId),
      ['problem-visual-cue', 'problem', 'problem-extended'],
    );
    const writable = writableRoomAssets([result], { additiveVisualCues: true });
    assert.deepEqual(
      writable.map((asset) => asset.roomId),
      ['problem-visual-cue'],
    );
    for (const asset of writable) {
      mkdirSync(path.dirname(asset.target), { recursive: true });
      writeFileSync(asset.target, asset.bytes);
    }
    assert.deepEqual(readFileSync(parentTarget), parentBefore);
    assert.deepEqual(readFileSync(extendedTarget), extendedBefore);

    await sharp(plate({ r: 10, g: 140, b: 210 }))
      .png()
      .toFile(path.join(roomRoot, 'room.png'));
    await sharp(plate({ r: 210, g: 140, b: 10 }))
      .png()
      .toFile(path.join(roomRoot, 'variants/room-extended.png'));
    const refreshRoomIds = new Set(['example']);
    const refreshed = await buildProblemRoomAssets(
      {
        id: 'example',
        title: 'Example',
        course: { id: 'arrays' },
        memoryRoom: { hero: 'arrays/example' },
      },
      { id: 'example', setting: 'setting', kit: 'kit' },
      {
        workstation,
        targetRoot,
        additiveVisualCues: true,
        refreshRoomIds,
        visualCueReviewManifest: visualCueReviewManifest(
          workstation,
          visualCueSource,
          visualCuePromptSource,
        ),
      },
    );
    assert.notDeepEqual(refreshed.parent.bytes, parentBefore);
    assert.notDeepEqual(refreshed.extension.bytes, extendedBefore);
    assert.deepEqual(
      writableRoomAssets([refreshed], { additiveVisualCues: true, refreshRoomIds })
        .map((asset) => asset.roomId),
      ['problem', 'problem-extended', 'problem-visual-cue'],
    );
  });

  it('fails additive mode when a preserved parent or extended target is missing', async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'designed-room-additive-missing-'));
    temporaryRoots.push(root);
    const workstation = path.join(root, 'workstation');
    const targetRoot = path.join(root, 'target');
    const parentTarget = path.join(targetRoot, 'arrays/example.webp');
    const problem = {
      id: 'example',
      title: 'Example',
      course: { id: 'arrays' },
      memoryRoom: { hero: 'arrays/example' },
    };
    const room = { id: 'example', setting: 'setting', kit: 'kit' };
    const options = { workstation, targetRoot, additiveVisualCues: true };

    await assert.rejects(
      () => buildProblemRoomAssets(problem, room, options),
      /existing published WebP: .*arrays\/example\.webp/,
    );
    mkdirSync(path.dirname(parentTarget), { recursive: true });
    await sharp({
      create: {
        width: 1376,
        height: 768,
        channels: 3,
        background: { r: 23, g: 45, b: 67 },
      },
    })
      .webp()
      .toFile(parentTarget);
    await assert.rejects(
      () => buildProblemRoomAssets(problem, room, options),
      /existing published WebP: .*arrays\/example\/extended\.webp/,
    );
  });
});
