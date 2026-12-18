import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export function retiredRoomIds(manifest) {
  if (manifest?.schemaVersion !== 1 || !Array.isArray(manifest.rooms)) {
    throw new Error('Retired room image manifest must contain a rooms array.');
  }
  const ids = new Set();
  for (const { itemId, roomId, sourceImagePath } of manifest.rooms) {
    if (!/^[a-z0-9-]+$/.test(itemId) || !/^problem(?:-[a-z0-9-]+)?$/.test(roomId)) {
      throw new Error(`Invalid retired room image: ${itemId}/${roomId}`);
    }
    if (
      typeof sourceImagePath !== 'string' ||
      !/^problems\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+\/(?:variants\/)?[a-z0-9.-]+\.png$/.test(
        sourceImagePath,
      ) ||
      sourceImagePath.split('/')[3] !== itemId
    ) {
      throw new Error(`Invalid retired room source: ${itemId}/${roomId}`);
    }
    const id = `${itemId}/${roomId}`;
    if (ids.has(id)) throw new Error(`Duplicate retired room image: ${id}`);
    ids.add(id);
  }
  return ids;
}

export function assertRetiredRoomSourcesAbsent(manifest, sourceRoot) {
  retiredRoomIds(manifest);
  for (const { itemId, roomId, sourceImagePath } of manifest.rooms) {
    if (existsSync(path.join(sourceRoot, sourceImagePath))) {
      throw new Error(`Retired room source was restored: ${itemId}/${roomId}`);
    }
  }
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export function workstationRelativePath(sourceRoot, sourcePath) {
  return path.relative(sourceRoot, sourcePath).split(path.sep).join('/');
}

export function reviewedVisualCueFields(review) {
  const metadata = review?.metadata;
  const keys =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? Object.keys(metadata).sort().join(',')
      : '';
  if (
    !metadata ||
    Array.isArray(metadata) ||
    typeof metadata !== 'object' ||
    !['enrichment,mnemonic', 'characters,enrichment,mnemonic'].includes(keys) ||
    (Object.hasOwn(metadata, 'characters') && !Array.isArray(metadata.characters))
  )
    return null;
  const mnemonic = typeof metadata.mnemonic === 'string' ? metadata.mnemonic.trim() : '';
  const enrichment = typeof metadata.enrichment === 'string' ? metadata.enrichment.trim() : '';
  return mnemonic && enrichment
    ? { mnemonic, enrichment, ...(metadata.characters ? { characters: metadata.characters } : {}) }
    : null;
}

export function buildReviewedVisualCueMetadata(extensionMetadata, review) {
  const fields = reviewedVisualCueFields(review);
  if (!fields)
    throw new Error('Approved visual cue requires reviewed mnemonic and enrichment metadata.');
  return normalizePublishedRoomMetadata({ ...extensionMetadata, ...fields }, 'extension');
}

export function activeVisualCueReview(reviewManifest, problemId) {
  const review = reviewManifest?.reviews?.[problemId];
  return review?.replacement ?? review;
}

export function isVisualCuePublicationApproved(
  problemId,
  imageSource,
  promptSource,
  sourceRoot,
  reviewManifest,
) {
  const review = activeVisualCueReview(reviewManifest, problemId);
  const publishableState = reviewManifest?.contract?.publishableState;
  if (
    reviewManifest?.schemaVersion !== 1 ||
    reviewManifest?.contract?.defaultPublicationState !== 'excluded' ||
    publishableState !== 'approved' ||
    review?.state !== publishableState ||
    review?.roomId !== problemId ||
    !['v2.2', 'v2.6', 'v2.15', 'v2.17', 'v3.1'].includes(review?.grammarVersion) ||
    !reviewedVisualCueFields(review) ||
    review?.imagePath !== workstationRelativePath(sourceRoot, imageSource) ||
    review?.promptPath !== workstationRelativePath(sourceRoot, promptSource) ||
    !existsSync(imageSource) ||
    !existsSync(promptSource)
  ) {
    return false;
  }
  return (
    review.imageSha256 === sha256(readFileSync(imageSource)) &&
    review.promptSha256 === sha256(readFileSync(promptSource))
  );
}

export function isGoogleRoomApproved(roomId, original, image, prompt, recordPath) {
  if (![original, image, prompt, recordPath].every(existsSync)) return false;
  const record = readJson(recordPath);
  const prefix = '# Google enhanced Memory Room\n\n';
  const promptText = readFileSync(prompt, 'utf8');
  return (
    record.publication === 'approved' &&
    record.itemId === roomId &&
    typeof record.project === 'string' &&
    record.project.length > 0 &&
    record.referenceSha256 === sha256(readFileSync(original)) &&
    record.imageSha256 === sha256(readFileSync(image)) &&
    promptText.startsWith(prefix) &&
    record.promptSha256 === sha256(Buffer.from(promptText.slice(prefix.length).trimEnd()))
  );
}

function requiredMetadataString(metadata, field) {
  const value = metadata?.[field];
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Published room metadata requires non-empty ${field}.`);
  }
  return value.trim();
}

function requiredMetadataRecord(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Published room metadata requires ${field} to be an object.`);
  }
  return value;
}

function normalizedStringList(values, field) {
  if (!Array.isArray(values) || values.some((value) => typeof value !== 'string')) {
    throw new Error(`Published room metadata requires ${field} to be a string array.`);
  }
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function normalizedIdMeaningList(values, field) {
  if (!Array.isArray(values)) {
    throw new Error(`Published room metadata requires ${field} to be an array.`);
  }
  const seen = new Set();
  return values.map((raw, index) => {
    const value = requiredMetadataRecord(raw, `${field}[${index}]`);
    const id = requiredMetadataString(value, 'id');
    if (seen.has(id)) throw new Error(`Published room metadata has duplicate ${field} id: ${id}.`);
    seen.add(id);
    return { id, meaning: requiredMetadataString(value, 'meaning') };
  });
}

function normalizedCharacters(values) {
  if (!Array.isArray(values)) {
    throw new Error('Published room metadata requires characters to be an array.');
  }
  const seen = new Set();
  return values.map((raw, index) => {
    const value = requiredMetadataRecord(raw, `characters[${index}]`);
    const id = requiredMetadataString(value, 'id');
    if (seen.has(id)) throw new Error(`Published room metadata has duplicate character id: ${id}.`);
    seen.add(id);
    return { id, roles: normalizedStringList(value.roles, `characters[${index}].roles`) };
  });
}

export function normalizePublishedRoomMetadata(metadata, role) {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    throw new Error('Published room metadata must be an object.');
  }
  if (role !== 'parent' && role !== 'extension') {
    throw new Error('Published room metadata requires a parent or extension role.');
  }
  const setting = requiredMetadataRecord(metadata.setting, 'setting');
  const techniques = requiredMetadataRecord(metadata.techniques, 'techniques');
  const channels = requiredMetadataRecord(metadata.channels, 'channels');
  const trap = channels.trap;
  if (trap !== undefined && typeof trap !== 'string') {
    throw new Error('Published room metadata requires channels.trap to be a string when set.');
  }
  const enrichment = metadata.enrichment;
  if (enrichment !== undefined && typeof enrichment !== 'string') {
    throw new Error('Published room metadata requires enrichment to be a string when set.');
  }
  if (role === 'parent' && enrichment !== undefined) {
    throw new Error('Published room metadata allows enrichment only on extensions.');
  }

  return {
    setting: {
      id: requiredMetadataString(setting, 'id'),
      structure: requiredMetadataString(setting, 'structure'),
    },
    techniques: {
      pattern: requiredMetadataString(techniques, 'pattern'),
      beacons: normalizedIdMeaningList(techniques.beacons, 'techniques.beacons'),
      modifiers: normalizedStringList(techniques.modifiers, 'techniques.modifiers'),
    },
    characters: normalizedCharacters(metadata.characters),
    props: normalizedIdMeaningList(metadata.props, 'props'),
    channels: {
      difficulty: requiredMetadataString(channels, 'difficulty'),
      complexity: requiredMetadataString(channels, 'complexity'),
      ...(typeof trap === 'string' && trap.trim() ? { trap: trap.trim() } : {}),
    },
    mnemonic: requiredMetadataString(metadata, 'mnemonic'),
    solutionCue: requiredMetadataString(metadata, 'solutionCue'),
    ...(role === 'extension' && typeof enrichment === 'string' && enrichment.trim()
      ? { enrichment: enrichment.trim() }
      : {}),
  };
}

function indexedById(values, field) {
  if (!Array.isArray(values)) throw new Error(`Asset index ${field} must be an array.`);
  const index = new Map();
  for (const value of values) {
    if (!value || typeof value.id !== 'string' || !value.id.trim() || index.has(value.id)) {
      throw new Error(`Asset index ${field} ids must be present and unique.`);
    }
    index.set(value.id, value);
  }
  return index;
}

export function validateMetadataAssetIndex(assetIndex) {
  if (!assetIndex || typeof assetIndex !== 'object' || Array.isArray(assetIndex)) {
    throw new Error('Memory-room asset index must be an object.');
  }
  const settings = indexedById(assetIndex.settings, 'settings');
  const beacons = indexedById(assetIndex.beacons, 'beacons');
  const characters = indexedById(assetIndex.characters, 'characters');
  const props = indexedById(assetIndex.props, 'props');
  for (const setting of settings.values()) requiredMetadataString(setting, 'structure');
  for (const beacon of beacons.values()) requiredMetadataString(beacon, 'meaning');
  for (const prop of props.values()) requiredMetadataString(prop, 'idea');
  return { settings, beacons, characters, props };
}

function splitCharacterIds(value) {
  if (typeof value !== 'string') return [];
  return value
    .split(/\s*(?:,|\+)\s*/)
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean)
    .map((id) => {
      if (id === 'null') return 'mr-null';
      if (id === 'quest') return 'prof-quest';
      return id;
    });
}

function characterMetadata(room, characters, strictMetadata) {
  const ordered = new Map();
  const add = (raw, role) => {
    for (const id of splitCharacterIds(raw)) {
      if (!characters.has(id)) {
        if (strictMetadata) throw new Error(`Unknown character ${id} in room ${room.id}.`);
        continue;
      }
      const roles = ordered.get(id) ?? [];
      if (!roles.includes(role)) roles.push(role);
      ordered.set(id, roles);
    }
  };
  add(room.anchor?.owner, 'owner');
  add(room.anchor?.performer, 'performer');
  for (const support of room.support ?? []) {
    add(support.owner, 'support');
    add(support.performer, 'support');
  }
  for (const cast of room.cast ?? []) add(cast, 'cast');
  add(room.witness?.human, 'witness');
  if (room.null_marker) add('mr-null', 'null-marker');
  return [...ordered].map(([id, roles]) => ({ id, roles }));
}

function reviewedNote(roomExtension, section, strictMetadata, roomId) {
  const review = roomExtension?.review;
  const value = review?.[section];
  const approved = review?.state === 'approved' && value?.status === 'pass';
  const notes = typeof value?.notes === 'string' ? value.notes.trim() : '';
  if (strictMetadata && (!approved || !notes)) {
    throw new Error(`Room ${roomId} requires an approved ${section} review with notes.`);
  }
  return notes;
}

export function buildPublishedRoomMetadata(
  problem,
  room,
  assetIndex,
  roomExtension,
  role,
  options = {},
) {
  const strictMetadata = options.strict === true;
  const index = validateMetadataAssetIndex(assetIndex);
  const setting = index.settings.get(room.setting);
  if (!setting) throw new Error(`Unknown setting ${room.setting} in room ${room.id}.`);

  const beaconIds = [];
  const addBeacon = (id) => {
    if (typeof id !== 'string' || !index.beacons.has(id) || beaconIds.includes(id)) return;
    beaconIds.push(id);
  };
  addBeacon(room.anchor?.beacon);
  if (!beaconIds.length) addBeacon(room.kit);
  for (const support of room.support ?? []) addBeacon(support.beacon);

  const props = (room.props ?? []).map(({ id }) => {
    const prop = index.props.get(id);
    if (!prop) throw new Error(`Unknown prop ${id} in room ${room.id}.`);
    return { id, meaning: prop.idea };
  });
  const mnemonic = reviewedNote(roomExtension, 'mnemonic', strictMetadata, room.id);
  const enrichment = reviewedNote(
    roomExtension,
    'enrichment',
    strictMetadata && role === 'extension',
    room.id,
  );
  const pattern = problem.pattern ?? problem.summary;
  const solutionCue = room.probe?.means;
  if (strictMetadata && (typeof solutionCue !== 'string' || !solutionCue.trim())) {
    throw new Error(`Room ${room.id} requires a solution cue from probe.means.`);
  }

  return normalizePublishedRoomMetadata(
    {
      setting: { id: room.setting, structure: setting.structure },
      techniques: {
        pattern,
        beacons: beaconIds.map((id) => ({ id, meaning: index.beacons.get(id).meaning })),
        modifiers: (room.modifiers ?? []).map(({ name }) => name),
      },
      characters: characterMetadata(room, index.characters, strictMetadata),
      props,
      channels: {
        difficulty: problem.difficulty,
        complexity: room.danger?.complexity ?? room.climb?.complexity,
        ...(typeof room.trap === 'string' && room.trap.trim() ? { trap: room.trap } : {}),
      },
      mnemonic: mnemonic || room.turn,
      solutionCue,
      ...(role === 'extension' && enrichment ? { enrichment } : {}),
    },
    role,
  );
}
