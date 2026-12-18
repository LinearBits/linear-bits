import { readFileSync } from 'node:fs';
import path from 'node:path';
import { memoryLanguagePath } from '../../web/scripts/lib/memoryLanguage.mjs';

const retiredRoomImages = JSON.parse(
  readFileSync(memoryLanguagePath('catalog/designed/problems/retired-room-images.json'), 'utf8'),
);
const retiredRoomPairs = new Set(
  retiredRoomImages.rooms.map(({ itemId, roomId }) => `${itemId}/${roomId}`),
);

/**
 * @param {string} logicalPath e.g. memory-scenes/algorithms-house/two-pointers.webp
 * @param {string} sha12
 */
export function hashedKeyForLogicalPath(logicalPath, sha12) {
  const ext = path.extname(logicalPath);
  const withoutExt = logicalPath.slice(0, -ext.length);
  return `${withoutExt}.${sha12}${ext}`;
}

function isRecord(value) {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

function requireMetadataString(value, field, logicalPath) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Published room metadata requires non-empty ${field} for ${logicalPath}.`);
  }
}

function requireMetadataRecord(value, field, logicalPath, allowedKeys) {
  if (!isRecord(value)) {
    throw new Error(
      `Published room metadata requires ${field} to be an object for ${logicalPath}.`,
    );
  }
  const unknown = Object.keys(value).filter((key) => !allowedKeys.includes(key));
  if (unknown.length) {
    throw new Error(
      `Published room metadata has unsupported ${field}.${unknown[0]} for ${logicalPath}.`,
    );
  }
}

function requireMetadataArray(value, field, logicalPath, allowEmpty = false) {
  if (!Array.isArray(value) || (!allowEmpty && value.length === 0)) {
    throw new Error(`Published room metadata requires non-empty ${field} for ${logicalPath}.`);
  }
}

function requireUniqueMetadataIds(values, field, logicalPath) {
  const ids = new Set();
  for (const value of values) {
    if (ids.has(value.id)) {
      throw new Error(
        `Published room metadata has duplicate ${field} id ${value.id} for ${logicalPath}.`,
      );
    }
    ids.add(value.id);
  }
}

function validatePublishedRoomMetadata(metadata, role, logicalPath) {
  const allowedMetadataKeys = [
    'setting',
    'techniques',
    'characters',
    'props',
    'channels',
    'mnemonic',
    'solutionCue',
    'enrichment',
  ];
  requireMetadataRecord(metadata, 'metadata', logicalPath, allowedMetadataKeys);

  requireMetadataRecord(metadata.setting, 'setting', logicalPath, ['id', 'structure']);
  requireMetadataString(metadata.setting.id, 'setting.id', logicalPath);
  requireMetadataString(metadata.setting.structure, 'setting.structure', logicalPath);

  requireMetadataRecord(metadata.techniques, 'techniques', logicalPath, [
    'pattern',
    'beacons',
    'modifiers',
  ]);
  requireMetadataString(metadata.techniques.pattern, 'techniques.pattern', logicalPath);
  requireMetadataArray(metadata.techniques.beacons, 'techniques.beacons', logicalPath, true);
  for (const beacon of metadata.techniques.beacons) {
    requireMetadataRecord(beacon, 'techniques.beacons[]', logicalPath, ['id', 'meaning']);
    requireMetadataString(beacon.id, 'techniques.beacons[].id', logicalPath);
    requireMetadataString(beacon.meaning, 'techniques.beacons[].meaning', logicalPath);
  }
  requireUniqueMetadataIds(metadata.techniques.beacons, 'techniques.beacons', logicalPath);
  requireMetadataArray(metadata.techniques.modifiers, 'techniques.modifiers', logicalPath, true);
  if (
    metadata.techniques.modifiers.some(
      (modifier) => typeof modifier !== 'string' || !modifier.trim(),
    ) ||
    new Set(metadata.techniques.modifiers).size !== metadata.techniques.modifiers.length
  ) {
    throw new Error(`Published room metadata has invalid techniques.modifiers for ${logicalPath}.`);
  }

  requireMetadataArray(metadata.characters, 'characters', logicalPath);
  for (const character of metadata.characters) {
    requireMetadataRecord(character, 'characters[]', logicalPath, ['id', 'roles']);
    requireMetadataString(character.id, 'characters[].id', logicalPath);
    requireMetadataArray(character.roles, 'characters[].roles', logicalPath);
    if (
      character.roles.some(
        (characterRole) => typeof characterRole !== 'string' || !characterRole.trim(),
      ) ||
      new Set(character.roles).size !== character.roles.length
    ) {
      throw new Error(`Published room metadata has invalid characters[].roles for ${logicalPath}.`);
    }
  }
  requireUniqueMetadataIds(metadata.characters, 'characters', logicalPath);

  requireMetadataArray(metadata.props, 'props', logicalPath, true);
  for (const prop of metadata.props) {
    requireMetadataRecord(prop, 'props[]', logicalPath, ['id', 'meaning']);
    requireMetadataString(prop.id, 'props[].id', logicalPath);
    requireMetadataString(prop.meaning, 'props[].meaning', logicalPath);
  }
  requireUniqueMetadataIds(metadata.props, 'props', logicalPath);

  requireMetadataRecord(metadata.channels, 'channels', logicalPath, [
    'difficulty',
    'complexity',
    'trap',
  ]);
  requireMetadataString(metadata.channels.difficulty, 'channels.difficulty', logicalPath);
  requireMetadataString(metadata.channels.complexity, 'channels.complexity', logicalPath);
  if (Object.hasOwn(metadata.channels, 'trap')) {
    requireMetadataString(metadata.channels.trap, 'channels.trap', logicalPath);
  }
  requireMetadataString(metadata.mnemonic, 'mnemonic', logicalPath);
  requireMetadataString(metadata.solutionCue, 'solutionCue', logicalPath);

  if (Object.hasOwn(metadata, 'enrichment')) {
    if (role !== 'extension') {
      throw new Error(
        `Published parent room metadata cannot include enrichment for ${logicalPath}.`,
      );
    }
    requireMetadataString(metadata.enrichment, 'enrichment', logicalPath);
  }
}

function nestedLogicalPathForCanonical(canonical, variant) {
  const prefix = 'memory-scenes/problems/';
  const extension = '.webp';
  const hero =
    typeof canonical === 'string' && canonical.startsWith(prefix) && canonical.endsWith(extension)
      ? canonical.slice(prefix.length, -extension.length)
      : '';
  if (!/^[a-z0-9][a-z0-9/_-]*$/.test(hero) || hero.includes('..')) {
    throw new Error(`Invalid canonical problem-room path: ${canonical ?? '<missing>'}.`);
  }
  return `${canonical.slice(0, -extension.length)}/${variant}.webp`;
}

function extendedLogicalPathForCanonical(canonical) {
  return nestedLogicalPathForCanonical(canonical, 'extended');
}

function visualCueLogicalPathForCanonical(canonical) {
  return nestedLogicalPathForCanonical(canonical, 'visual-cue');
}

function googleLogicalPathForCanonical(canonical) {
  return nestedLogicalPathForCanonical(canonical, 'google-enhanced');
}

function validatePublishedRoom(room, canonical) {
  if (!isRecord(room)) throw new Error(`Invalid published room for ${canonical}.`);
  const expected =
    room.role === 'parent' && room.roomId === 'problem'
      ? { roomId: 'problem', logicalPath: canonical }
      : room.role === 'extension' && room.roomId === 'problem-extended'
        ? { roomId: 'problem-extended', logicalPath: extendedLogicalPathForCanonical(canonical) }
        : room.role === 'extension' && room.roomId === 'problem-visual-cue'
          ? {
              roomId: 'problem-visual-cue',
              logicalPath: visualCueLogicalPathForCanonical(canonical),
            }
          : room.role === 'extension' && room.roomId === 'problem-google-enhanced'
            ? {
                roomId: 'problem-google-enhanced',
                logicalPath: googleLogicalPathForCanonical(canonical),
              }
            : room.role === 'extension' && /^problem-alternate-[a-z0-9-]+$/.test(room.roomId)
              ? (() => {
                  const prefix = canonical.slice(0, -5) + '/alternate/';
                  const name = room.logicalPath.startsWith(prefix)
                    ? room.logicalPath.slice(prefix.length, -5)
                    : '';
                  return /^[a-z0-9][a-z0-9.-]*$/.test(name) &&
                    room.logicalPath.endsWith('.webp') &&
                    room.roomId === `problem-alternate-${name.replace(/[^a-z0-9-]/g, '-')}`
                    ? { roomId: room.roomId, logicalPath: room.logicalPath }
                    : null;
                })()
              : null;
  if (!expected)
    throw new Error(`Unknown published room role for ${canonical}: ${room.role ?? '<missing>'}.`);
  if (room.roomId !== expected.roomId || room.logicalPath !== expected.logicalPath) {
    throw new Error(`Published room path or id mismatch for ${canonical}.`);
  }
  if (
    typeof room.sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(room.sha256) ||
    typeof room.assetKey !== 'string' ||
    room.assetKey !== hashedKeyForLogicalPath(room.logicalPath, room.sha256.slice(0, 12)) ||
    room.dimensions?.width !== 1376 ||
    room.dimensions?.height !== 768
  ) {
    throw new Error(`Invalid published room asset metadata for ${room.logicalPath}.`);
  }
  validatePublishedRoomMetadata(room.metadata, room.role, room.logicalPath);
  if (
    room.sourceImagePath !== undefined &&
    (typeof room.sourceImagePath !== 'string' ||
      !/^problems\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+\/(?:variants\/)?[a-z0-9.-]+\.png$/.test(
        room.sourceImagePath,
      ))
  ) {
    throw new Error(`Invalid source image path for ${room.logicalPath}.`);
  }
}

function validateV2ProblemRoomSelections(selections) {
  const itemIds = new Set();
  const canonicalPaths = new Set();
  const publishedPaths = new Set();

  for (const selection of selections || []) {
    const canonical = selection?.canonicalLogicalPath;
    const twoSumPair = selection?.itemId === 'prep-arrays-two-sum';
    const extension = extendedLogicalPathForCanonical(canonical);
    const visualCue = visualCueLogicalPathForCanonical(canonical);
    const google = googleLogicalPathForCanonical(canonical);
    if (!selection?.itemId || itemIds.has(selection.itemId)) {
      throw new Error(
        `Duplicate or missing problem-room item id: ${selection?.itemId ?? '<missing>'}.`,
      );
    }
    if (canonicalPaths.has(canonical)) {
      throw new Error(`Duplicate canonical problem-room path: ${canonical}.`);
    }
    if (!Array.isArray(selection.publishedRooms)) {
      throw new Error(
        `Schema v2 must publish one parent and one extension for ${selection.itemId}.`,
      );
    }
    if (selection.publishedRooms.length === 0) {
      if (
        !retiredRoomPairs.has(`${selection.itemId}/problem`) ||
        !retiredRoomPairs.has(`${selection.itemId}/problem-extended`) ||
        !Array.isArray(selection.roomLogicalPaths) ||
        selection.roomLogicalPaths.length !== 0 ||
        selection.selectedRoomId !== null ||
        selection.selectedVariant !== null ||
        selection.selectedLogicalPath !== null ||
        selection.selectedAssetKey !== null ||
        selection.selectedCatalogEntry !== null
      ) {
        throw new Error(`Invalid intentionally roomless problem: ${selection.itemId}.`);
      }
      itemIds.add(selection.itemId);
      canonicalPaths.add(canonical);
      continue;
    }
    const preliminaryRoomIds = new Set();
    for (const room of selection.publishedRooms) {
      validatePublishedRoom(room, canonical);
      if (preliminaryRoomIds.has(room.roomId)) {
        throw new Error(`Duplicate published room id for ${selection.itemId}: ${room.roomId}.`);
      }
      preliminaryRoomIds.add(room.roomId);
    }
    const visualCuePublished = selection.publishedRooms.some(
      (room) => room?.roomId === 'problem-visual-cue',
    );
    const googlePublished = selection.publishedRooms.some(
      (room) => room?.roomId === 'problem-google-enhanced',
    );
    const alternateRooms = selection.publishedRooms.filter((room) =>
      room?.roomId?.startsWith('problem-alternate-'),
    );
    const parentPublished = selection.publishedRooms.some((room) => room?.roomId === 'problem');
    const extendedPublished = selection.publishedRooms.some(
      (room) => room?.roomId === 'problem-extended',
    );
    const expectedSelected = twoSumPair
      ? { roomId: 'problem', variant: null, logicalPath: canonical }
      : visualCuePublished
        ? { roomId: 'problem-visual-cue', variant: 'visual-cue', logicalPath: visualCue }
        : extendedPublished
          ? { roomId: 'problem-extended', variant: 'extended', logicalPath: extension }
          : parentPublished
            ? { roomId: 'problem', variant: null, logicalPath: canonical }
            : googlePublished
              ? {
                  roomId: 'problem-google-enhanced',
                  variant: 'google-enhanced',
                  logicalPath: google,
                }
              : alternateRooms.length
                ? {
                    roomId: alternateRooms[0].roomId,
                    variant: 'alternate',
                    logicalPath: alternateRooms[0].logicalPath,
                  }
                : null;
    if (
      !expectedSelected ||
      selection.selectedRoomId !== expectedSelected.roomId ||
      selection.selectedVariant !== expectedSelected.variant ||
      selection.selectedLogicalPath !== expectedSelected.logicalPath
    ) {
      throw new Error(`Schema v2 selected room is invalid for ${selection.itemId}.`);
    }
    if (
      selection.publishedRooms.length !==
      Number(parentPublished) +
        Number(extendedPublished) +
        Number(visualCuePublished) +
        Number(googlePublished) +
        alternateRooms.length
    ) {
      throw new Error(`Schema v2 published room count is invalid for ${selection.itemId}.`);
    }
    const paths = selection.publishedRooms.map((room) => room?.logicalPath);
    if (
      !Array.isArray(selection.roomLogicalPaths) ||
      selection.roomLogicalPaths.length !== paths.length ||
      selection.roomLogicalPaths.some((logicalPath, index) => logicalPath !== paths[index])
    ) {
      throw new Error(`Published room whitelist mismatch for ${selection.itemId}.`);
    }

    const roomIds = new Set();
    for (const room of selection.publishedRooms) {
      validatePublishedRoom(room, canonical);
      if (retiredRoomPairs.has(`${selection.itemId}/${room.roomId}`)) {
        throw new Error(
          `Retired problem room is still published: ${selection.itemId}/${room.roomId}.`,
        );
      }
      if (roomIds.has(room.roomId)) {
        throw new Error(`Duplicate published room id for ${selection.itemId}: ${room.roomId}.`);
      }
      if (publishedPaths.has(room.logicalPath)) {
        throw new Error(`Duplicate published problem-room path: ${room.logicalPath}.`);
      }
      roomIds.add(room.roomId);
      publishedPaths.add(room.logicalPath);
    }
    if (
      (!parentPublished && !retiredRoomPairs.has(`${selection.itemId}/problem`)) ||
      (!twoSumPair &&
        !extendedPublished &&
        !retiredRoomPairs.has(`${selection.itemId}/problem-extended`)) ||
      (twoSumPair &&
        (roomIds.size !== 1 || !roomIds.has('problem') || visualCuePublished || googlePublished))
    ) {
      throw new Error(`Schema v2 published rooms are incomplete for ${selection.itemId}.`);
    }
    if (twoSumPair) {
      const parentRoom = selection.publishedRooms.find((room) => room.roomId === 'problem');
      if (
        parentRoom?.sourceImagePath !==
        'problems/key-cabinet/magnifying-glass/prep-arrays-two-sum/variants/room-audit-scene-texture-v3.png'
      ) {
        throw new Error('Two Sum must publish only its reviewed selected parent image.');
      }
    }
    const expectedOrder = [
      ...(visualCuePublished ? ['problem-visual-cue'] : []),
      ...(parentPublished ? ['problem'] : []),
      ...(extendedPublished ? ['problem-extended'] : []),
    ];
    if (googlePublished) expectedOrder.push('problem-google-enhanced');
    expectedOrder.push(...alternateRooms.map((room) => room.roomId));
    if (selection.publishedRooms.some((room, index) => room.roomId !== expectedOrder[index])) {
      throw new Error(`Schema v2 published room order is invalid for ${selection.itemId}.`);
    }
    const selectedRoom = selection.publishedRooms.find(
      (room) => room.roomId === selection.selectedRoomId,
    );
    const selectedEntry = selection.selectedCatalogEntry;
    if (
      selectedRoom?.role !== (selectedRoom?.roomId === 'problem' ? 'parent' : 'extension') ||
      selectedRoom.logicalPath !== selection.selectedLogicalPath ||
      !isRecord(selectedEntry) ||
      selectedEntry.key !== selectedRoom?.assetKey ||
      selectedEntry.sha256 !== selectedRoom?.sha256 ||
      selectedEntry.width !== selectedRoom?.dimensions.width ||
      selectedEntry.height !== selectedRoom?.dimensions.height ||
      !Number.isSafeInteger(selectedEntry.bytes) ||
      selectedEntry.bytes <= 0 ||
      selection.selectedAssetKey !== selectedRoom?.assetKey
    ) {
      throw new Error(`Selected room catalog entry mismatch for ${canonical}.`);
    }
    if (
      !twoSumPair &&
      !paths.includes(extension) &&
      !retiredRoomPairs.has(`${selection.itemId}/problem-extended`)
    ) {
      throw new Error(`Extended room whitelist mismatch for ${selection.itemId}.`);
    }
    if (paths.includes(visualCue) !== roomIds.has('problem-visual-cue')) {
      throw new Error(`Visual-cue room whitelist mismatch for ${selection.itemId}.`);
    }
    if (paths.includes(google) !== roomIds.has('problem-google-enhanced')) {
      throw new Error(`Google room whitelist mismatch for ${selection.itemId}.`);
    }
    itemIds.add(selection.itemId);
    canonicalPaths.add(canonical);
  }
}

function assertPublishedCatalogEntry(room, entry) {
  if (
    !isRecord(entry) ||
    entry.key !== room.assetKey ||
    entry.sha256 !== room.sha256 ||
    entry.width !== room.dimensions.width ||
    entry.height !== room.dimensions.height ||
    !Number.isSafeInteger(entry.bytes) ||
    entry.bytes <= 0
  ) {
    throw new Error(`Published room catalog entry mismatch for ${room.logicalPath}.`);
  }
}

/**
 * Schema v1 promotes one selected room to the stable canonical path. Schema v2
 * keeps the parent and extension as separate explicitly whitelisted assets.
 *
 * @param {Record<string, unknown>} assets
 * @param {readonly Record<string, unknown>[]} selections
 */
export function canonicalizeProblemMemoryRoomAssets(assets, selections) {
  const next = { ...(assets || {}) };
  let promoted = 0;
  let removed = 0;

  const v2Selections = (selections || []).filter((selection) =>
    Array.isArray(selection?.publishedRooms),
  );
  if (v2Selections.length && v2Selections.length !== (selections || []).length) {
    throw new Error('Mixed problem-room selection policy schemas are not supported.');
  }
  if (v2Selections.length) {
    validateV2ProblemRoomSelections(v2Selections);
    const publishedRoomPaths = new Set(
      v2Selections.flatMap((selection) => selection.publishedRooms.map((room) => room.logicalPath)),
    );
    const whitelisted = new Set(
      [...publishedRoomPaths].flatMap((logicalPath) => [
        logicalPath,
        logicalPath.replace(/\.webp$/, '.gif'),
        logicalPath.replace(/\.webp$/, '.mp4'),
      ]),
    );
    const managedPrefixes = v2Selections.map((selection) => ({
      canonical: selection.canonicalLogicalPath,
      canonicalStem: selection.canonicalLogicalPath.slice(0, -'.webp'.length),
      nested: `${selection.canonicalLogicalPath.slice(0, -'.webp'.length)}/`,
    }));

    for (const logicalPath of Object.keys(next)) {
      const managed = managedPrefixes.some(
        ({ canonical, canonicalStem, nested }) =>
          logicalPath === canonical ||
          logicalPath === `${canonicalStem}.gif` ||
          logicalPath === `${canonicalStem}.mp4` ||
          logicalPath.startsWith(nested),
      );
      if (managed && !whitelisted.has(logicalPath)) {
        delete next[logicalPath];
        removed += 1;
      }
    }

    for (const selection of v2Selections) {
      for (const room of selection.publishedRooms) {
        const catalogEntry = next[room.logicalPath];
        if (catalogEntry) assertPublishedCatalogEntry(room, catalogEntry);
        const entry =
          room.logicalPath === selection.selectedLogicalPath
            ? selection.selectedCatalogEntry
            : catalogEntry;
        if (!entry) {
          throw new Error(
            `Published problem-room asset is absent from the catalog: ${room.logicalPath}`,
          );
        }
        assertPublishedCatalogEntry(room, entry);
        next[room.logicalPath] = entry;
      }
    }

    return {
      assets: next,
      stats: {
        reviewed: v2Selections.length,
        promoted: 0,
        removed,
        published: publishedRoomPaths.size,
      },
    };
  }

  for (const selection of selections || []) {
    const canonical = selection?.canonicalLogicalPath;
    const selected = selection?.selectedLogicalPath;
    const roomPaths = selection?.roomLogicalPaths;
    if (
      !canonical ||
      !selected ||
      !Array.isArray(roomPaths) ||
      !roomPaths.includes(canonical) ||
      !roomPaths.includes(selected)
    ) {
      throw new Error('Invalid problem-room selection policy entry.');
    }

    const policyEntry = selection.selectedCatalogEntry;
    if (
      policyEntry != null &&
      (typeof policyEntry !== 'object' ||
        typeof policyEntry.key !== 'string' ||
        typeof policyEntry.sha256 !== 'string' ||
        typeof policyEntry.bytes !== 'number')
    ) {
      throw new Error(`Invalid selected catalog entry for ${canonical}.`);
    }
    if (
      policyEntry &&
      selection.selectedAssetKey &&
      policyEntry.key !== selection.selectedAssetKey
    ) {
      throw new Error(`Selected catalog key mismatch for ${canonical}.`);
    }

    const selectedEntry = policyEntry || next[selected] || next[canonical];
    if (!selectedEntry) {
      throw new Error(`Selected problem-room asset is absent from the catalog: ${selected}`);
    }
    if (selected !== canonical && next[selected]) promoted += 1;
    next[canonical] = selectedEntry;

    for (const logical of roomPaths) {
      if (logical === canonical || !(logical in next)) continue;
      delete next[logical];
      removed += 1;
    }
  }

  return {
    assets: next,
    stats: { reviewed: selections?.length || 0, promoted, removed },
  };
}

/**
 * @param {string} logicalPath
 * @param {readonly { canonicalLogicalPath: string, selectedLogicalPath: string }[]} selections
 */
export function sourceLogicalPathForPublishedLogicalPath(logicalPath, selections) {
  const selection = (selections || []).find((entry) => entry?.canonicalLogicalPath === logicalPath);
  if (Array.isArray(selection?.publishedRooms)) return logicalPath;
  return selection?.selectedLogicalPath || logicalPath;
}

export function validateProblemRoomSelectionPolicy(parsed, expectedProblems = 381) {
  if (![1, 2].includes(parsed?.schemaVersion) || !Array.isArray(parsed.selections)) {
    throw new Error('Unsupported problem-room selection policy schema.');
  }
  const expected = parsed?.scope?.problemsAssigned;
  if (expected !== expectedProblems || parsed.selections.length !== expected) {
    throw new Error(
      `Problem-room selection policy must assign all ${expectedProblems} problems; found ${parsed.selections.length}.`,
    );
  }

  if (parsed.schemaVersion === 2) {
    validateV2ProblemRoomSelections(parsed.selections);
    const extensionCount = parsed.selections.filter((selection) =>
      selection.publishedRooms.some((room) => room.roomId === 'problem-extended'),
    ).length;
    const parentCount = parsed.selections.filter((selection) =>
      selection.publishedRooms.some((room) => room.roomId === 'problem'),
    ).length;
    const visualCueCount = parsed.selections.filter((selection) =>
      selection.publishedRooms.some((room) => room.roomId === 'problem-visual-cue'),
    ).length;
    const googleCount = parsed.selections.filter((selection) =>
      selection.publishedRooms.some((room) => room.roomId === 'problem-google-enhanced'),
    ).length;
    const alternateCount = parsed.selections.reduce(
      (count, selection) =>
        count +
        selection.publishedRooms.filter((room) => room.roomId.startsWith('problem-alternate-'))
          .length,
      0,
    );
    const problemsWithTwoPublishedRooms = parsed.selections.filter(
      (selection) => selection.publishedRooms.length === 2,
    ).length;
    const problemsWithThreePublishedRooms = parsed.selections.filter(
      (selection) => selection.publishedRooms.length === 3,
    ).length;
    const problemsWithFourPublishedRooms = parsed.selections.filter(
      (selection) => selection.publishedRooms.length === 4,
    ).length;
    const expectedScope = {
      parentRoomsPublished: parentCount,
      extendedRoomsPublished: extensionCount,
      visualCueRoomsPublished: visualCueCount,
      roomsPublished: parentCount + extensionCount + visualCueCount + googleCount + alternateCount,
      problemsWithTwoPublishedRooms,
      problemsWithThreePublishedRooms,
      problemsPendingExtendedRoom: parsed.selections.filter(
        (selection) =>
          selection.itemId !== 'prep-arrays-two-sum' &&
          !selection.publishedRooms.some((room) => room.roomId === 'problem-extended') &&
          !retiredRoomPairs.has(`${selection.itemId}/problem-extended`),
      ).length,
      roomlessProblems: parsed.selections.filter(
        (selection) => selection.publishedRooms.length === 0,
      ).length,
      finalComplete: parsed.selections.every((selection) =>
        selection.publishedRooms.length === 0
          ? retiredRoomPairs.has(`${selection.itemId}/problem`) &&
            retiredRoomPairs.has(`${selection.itemId}/problem-extended`)
          : selection.itemId === 'prep-arrays-two-sum' ||
            selection.publishedRooms.some((room) => room.roomId === 'problem-extended') ||
            retiredRoomPairs.has(`${selection.itemId}/problem-extended`),
      ),
    };
    if (googleCount || Object.hasOwn(parsed.scope || {}, 'googleRoomsPublished')) {
      expectedScope.googleRoomsPublished = googleCount;
      expectedScope.problemsWithFourPublishedRooms = problemsWithFourPublishedRooms;
    }
    if (alternateCount || Object.hasOwn(parsed.scope || {}, 'alternateRoomsPublished')) {
      expectedScope.alternateRoomsPublished = alternateCount;
    }
    for (const [key, value] of Object.entries(expectedScope)) {
      if (parsed.scope?.[key] !== value) {
        throw new Error(`Schema v2 problem-room scope mismatch for ${key}.`);
      }
    }
    return parsed.selections;
  }

  const itemIds = new Set();
  const canonicalPaths = new Set();
  for (const selection of parsed.selections) {
    if (!selection?.itemId || itemIds.has(selection.itemId)) {
      throw new Error(
        `Duplicate or missing problem-room item id: ${selection?.itemId ?? '<missing>'}.`,
      );
    }
    if (!selection?.canonicalLogicalPath || canonicalPaths.has(selection.canonicalLogicalPath)) {
      throw new Error(
        `Duplicate or missing canonical problem-room path: ${selection?.canonicalLogicalPath ?? '<missing>'}.`,
      );
    }
    itemIds.add(selection.itemId);
    canonicalPaths.add(selection.canonicalLogicalPath);
  }
  return parsed.selections;
}
