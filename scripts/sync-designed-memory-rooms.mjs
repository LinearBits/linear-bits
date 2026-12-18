#!/usr/bin/env node

import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryLanguagePath } from '../web/scripts/lib/memoryLanguage.mjs';

import {
  activeVisualCueReview,
  assertRetiredRoomSourcesAbsent,
  buildPublishedRoomMetadata,
  buildReviewedVisualCueMetadata,
  isGoogleRoomApproved,
  isVisualCuePublicationApproved,
  normalizePublishedRoomMetadata,
  retiredRoomIds,
  sha256,
  validateMetadataAssetIndex,
  workstationRelativePath,
} from './assets/designed-room-metadata.mjs';
import {
  assertGeneratedVisualCuePublicationPolicy,
  buildRuntimeSelectionIndex,
  writableRoomAssets,
} from './assets/designed-room-policy.mjs';
export {
  activeVisualCueReview,
  assertGeneratedVisualCuePublicationPolicy,
  assertRetiredRoomSourcesAbsent,
  buildPublishedRoomMetadata,
  buildReviewedVisualCueMetadata,
  buildRuntimeSelectionIndex,
  isGoogleRoomApproved,
  isVisualCuePublicationApproved,
  normalizePublishedRoomMetadata,
  retiredRoomIds,
  validateMetadataAssetIndex,
  writableRoomAssets,
};
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const workstation = process.env.MEMORY_ROOM_WORKSTATION
  ? path.resolve(process.env.MEMORY_ROOM_WORKSTATION)
  : memoryLanguagePath('catalog/designed');
const problemsPath = path.join(workstation, 'problems/problems.json');
const roomsPath = path.join(workstation, 'problems/rooms.json');
const assetIndexPath = path.join(workstation, 'assets/asset-index.json');
const roomExtensionsPath = path.join(workstation, 'problems/room-extensions.json');
const visualCueReviewsPath = path.join(workstation, 'problems/visual-cue-reviews.json');
const sceneTexturePromotionsPath = path.join(workstation, 'problems/scene-texture-promotions.json');
const retiredRoomImagesPath = path.join(workstation, 'problems/retired-room-images.json');
const targetRoot = process.env.MEMORY_ROOM_TARGET_ROOT
  ? path.resolve(process.env.MEMORY_ROOM_TARGET_ROOT)
  : memoryLanguagePath('catalog/generated/memory-scenes/problems');
const selectionsPath = process.env.MEMORY_ROOM_SELECTIONS_PATH
  ? path.resolve(process.env.MEMORY_ROOM_SELECTIONS_PATH)
  : path.join(repoRoot, 'node_modules/@linearbits/shared/dist/assets/problem-room-selections.json');
const runtimeSelectionsPath = process.env.MEMORY_ROOM_RUNTIME_SELECTIONS_PATH
  ? path.resolve(process.env.MEMORY_ROOM_RUNTIME_SELECTIONS_PATH)
  : path.join(
      repoRoot,
      'node_modules/@linearbits/shared/dist/assets/problem-room-runtime-selections.json',
    );
const catalogManifestPath = path.join(
  repoRoot,
  'node_modules/@linearbits/shared/dist/assets/catalog-manifest.json',
);
const alternateMethodsPath = path.join(repoRoot, 'web/src/content/memoryRoomAlternateMethods.json');
const check = process.argv.includes('--check');
const progress = process.argv.includes('--progress');
const strict = process.argv.includes('--strict') || process.argv.includes('--final');
const additiveVisualCues = process.argv.includes('--additive-visual-cues');
const alternateMetadataOnly = process.argv.includes('--alternate-metadata-only');
const refreshRoomIdsArg = process.argv.find((arg) => arg.startsWith('--refresh-room-ids='));
const refreshRoomIds = refreshRoomIdsArg
  ? new Set(refreshRoomIdsArg.slice('--refresh-room-ids='.length).split(',').filter(Boolean))
  : null;
const approveAlternateArgs = process.argv
  .filter((arg) => arg.startsWith('--approve-alternate='))
  .map((arg) => arg.slice('--approve-alternate='.length));
if (refreshRoomIdsArg && (!additiveVisualCues || !refreshRoomIds.size)) {
  throw new Error('--refresh-room-ids requires --additive-visual-cues and at least one room id.');
}
const checkPublicationPolicy = process.argv.includes('--check-publication-policy');
const require = createRequire(import.meta.url);
const sharp = require('sharp');
const twoSumProblemId = 'prep-arrays-two-sum';
const sceneTexturePromotions = existsSync(sceneTexturePromotionsPath)
  ? new Map(
      JSON.parse(readFileSync(sceneTexturePromotionsPath, 'utf8')).rooms.map((room) => [
        room.itemId,
        room,
      ]),
    )
  : new Map();
const alternateMethods = JSON.parse(readFileSync(alternateMethodsPath, 'utf8'));

function alternateRoomMetadata(metadata, method) {
  return {
    ...metadata,
    techniques: { ...metadata.techniques, pattern: method.name },
    channels: { ...metadata.channels, complexity: method.complexity, trap: method.trap },
    mnemonic: method.oddity,
    solutionCue: method.code,
    enrichment: method.structure,
  };
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

function catalogEntry(logicalPath, bytes) {
  const digest = sha256(bytes);
  const ext = path.extname(logicalPath);
  return {
    key: `${logicalPath.slice(0, -ext.length)}.${digest.slice(0, 12)}${ext}`,
    sha256: digest,
    bytes: bytes.length,
    width: 1376,
    height: 768,
  };
}

export function assertInventory(problems, rooms) {
  if (!Array.isArray(problems) || problems.length !== 381) {
    throw new Error(`Expected 381 problems, found ${problems?.length ?? 'invalid JSON'}.`);
  }
  if (!Array.isArray(rooms) || rooms.length !== 381) {
    throw new Error(`Expected 381 rooms, found ${rooms?.length ?? 'invalid JSON'}.`);
  }
  const problemIds = new Set(problems.map((problem) => problem.id));
  const roomIds = new Set(rooms.map((room) => room.id));
  const heroes = new Set(problems.map((problem) => problem.memoryRoom?.hero));
  if (
    problemIds.size !== 381 ||
    roomIds.size !== 381 ||
    heroes.size !== 381 ||
    heroes.has(undefined)
  ) {
    throw new Error(
      'Problem ids, room ids, and memory-room heroes must each be unique and complete.',
    );
  }
  const missingRooms = [...problemIds].filter((id) => !roomIds.has(id));
  if (missingRooms.length) throw new Error(`Rooms are missing for: ${missingRooms.join(', ')}`);
}

function safeHero(problem) {
  const hero = problem.memoryRoom.hero;
  if (!/^[a-z0-9][a-z0-9/_-]*$/.test(hero) || hero.includes('..')) {
    throw new Error(`Unsafe memory-room hero for ${problem.id}: ${hero}`);
  }
  return hero;
}

async function convertRoomSource(source, allowResize = false) {
  const sourceMeta = await sharp(source).metadata();
  if (
    sourceMeta.format !== 'png' ||
    (!allowResize && (sourceMeta.width !== 1376 || sourceMeta.height !== 768))
  ) {
    throw new Error(
      `Room must be a 1376x768 PNG: ${source} (${sourceMeta.format} ${sourceMeta.width}x${sourceMeta.height})`,
    );
  }
  return sharp(source)
    .flatten({ background: '#ffffff' })
    .resize(1376, 768, { fit: 'cover', position: 'centre' })
    .webp({ quality: 88, effort: 6 })
    .toBuffer();
}

async function buildAsset(descriptor) {
  const bytes = await convertRoomSource(descriptor.source, descriptor.allowResize === true);
  return {
    ...descriptor,
    bytes,
    entry: catalogEntry(descriptor.logicalPath, bytes),
  };
}

export function alternateRoomDescriptors(roomRoot, hero, outputRoot, excludedSources, metadata) {
  const variantsRoot = path.join(roomRoot, 'variants');
  if (!existsSync(variantsRoot)) return [];
  return readdirSync(variantsRoot)
    .filter((name) => /^[a-z0-9][a-z0-9.-]*\.png$/.test(name))
    .map((name) => path.join(variantsRoot, name))
    .filter((source) => !excludedSources.has(source))
    .sort()
    .map((source) => {
      const name = path.basename(source, '.png').replace(/^room-/, '');
      const logicalPath = `memory-scenes/problems/${hero}/alternate/${name}.webp`;
      const method = alternateMethods[logicalPath];
      return {
        role: 'extension',
        roomId: `problem-alternate-${name.replace(/[^a-z0-9-]/g, '-')}`,
        source,
        logicalPath,
        target: path.join(outputRoot, hero, 'alternate', `${name}.webp`),
        allowResize: true,
        ...(metadata
          ? {
              metadata: method
                ? alternateRoomMetadata(metadata, method)
                : {
                    ...metadata,
                    enrichment: `Alternate ${name.replace(/[-.]/g, ' ')} painting for this problem.`,
                  },
            }
          : {}),
      };
    });
}

export function selectApprovedAlternates(descriptors, approvedSources) {
  return {
    approved: descriptors.filter(({ source }) => approvedSources.has(source)),
    drafts: descriptors.filter(({ source }) => !approvedSources.has(source)),
  };
}

async function buildPreservedTargetAsset(descriptor) {
  if (!existsSync(descriptor.target)) {
    throw new Error(
      `Additive visual-cue sync requires an existing published WebP: ${descriptor.target}`,
    );
  }
  const bytes = readFileSync(descriptor.target);
  const targetMeta = await sharp(bytes).metadata();
  if (targetMeta.format !== 'webp' || targetMeta.width !== 1376 || targetMeta.height !== 768) {
    throw new Error(
      `Preserved room must be a 1376x768 WebP: ${descriptor.target} (${targetMeta.format} ${targetMeta.width}x${targetMeta.height})`,
    );
  }
  return {
    ...descriptor,
    bytes,
    entry: catalogEntry(descriptor.logicalPath, bytes),
  };
}

export async function buildProblemRoomAssets(problem, room, options = {}) {
  const sourceRoot = options.workstation || workstation;
  const outputRoot = options.targetRoot || targetRoot;
  const hero = safeHero(problem);
  const isRetired = (roomId) => options.retiredRoomIds?.has(`${problem.id}/${roomId}`) === true;
  const roomRoot = path.join(sourceRoot, 'problems', room.setting, room.kit, problem.id);
  const promotion = sceneTexturePromotions.get(problem.id);
  const promotedSource = promotion ? path.join(sourceRoot, promotion.sourceImagePath) : null;
  const replacedSource = promotion
    ? path.join(sourceRoot, promotion.replacedSourceImagePath)
    : null;
  const parentMetadata = options.assetIndex
    ? buildPublishedRoomMetadata(
        problem,
        room,
        options.assetIndex,
        options.roomExtension,
        'parent',
        { strict: options.strict === true },
      )
    : undefined;
  const parentDescriptor = {
    role: 'parent',
    roomId: 'problem',
    source:
      promotion?.roomId === 'problem'
        ? promotedSource
        : path.join(
            roomRoot,
            problem.id === twoSumProblemId ? 'variants/room-destiny.png' : 'room.png',
          ),
    logicalPath: `memory-scenes/problems/${hero}.webp`,
    target: path.join(outputRoot, `${hero}.webp`),
    ...(problem.id === twoSumProblemId || promotion?.roomId === 'problem'
      ? { allowResize: true }
      : {}),
    ...(parentMetadata ? { metadata: parentMetadata } : {}),
  };
  const extensionMetadata = options.assetIndex
    ? buildPublishedRoomMetadata(
        problem,
        room,
        options.assetIndex,
        options.roomExtension,
        'extension',
        { strict: options.strict === true },
      )
    : undefined;
  const extendedDescriptor = {
    role: 'extension',
    roomId: 'problem-extended',
    source:
      promotion?.roomId === 'problem-extended'
        ? promotedSource
        : path.join(roomRoot, 'variants/room-extended.png'),
    logicalPath: `memory-scenes/problems/${hero}/extended.webp`,
    target: path.join(outputRoot, hero, 'extended.webp'),
    ...(promotion?.roomId === 'problem-extended' ||
    options.roomExtension?.extended?.allowResize === true
      ? { allowResize: true }
      : {}),
    ...(extensionMetadata ? { metadata: extensionMetadata } : {}),
  };
  const activeReview = activeVisualCueReview(options.visualCueReviewManifest, problem.id);
  const visualCueDescriptor = {
    role: 'extension',
    roomId: 'problem-visual-cue',
    source: path.join(
      roomRoot,
      'variants',
      path.basename(activeReview?.imagePath || 'room-visual-cue.png'),
    ),
    logicalPath: `memory-scenes/problems/${hero}/visual-cue.webp`,
    target: path.join(outputRoot, hero, 'visual-cue.webp'),
    allowResize: true,
  };
  const visualCuePromptSource = path.join(
    roomRoot,
    'variants',
    path.basename(activeReview?.promptPath || 'prompt-visual-cue.md'),
  );
  const includeVisualCue = isVisualCuePublicationApproved(
    problem.id,
    visualCueDescriptor.source,
    visualCuePromptSource,
    sourceRoot,
    options.visualCueReviewManifest,
  );
  if (activeReview?.state === 'approved' && !includeVisualCue) {
    throw new Error(`Approved visual cue source does not match its review: ${problem.id}`);
  }
  if (includeVisualCue && extensionMetadata) {
    visualCueDescriptor.metadata = buildReviewedVisualCueMetadata(
      extensionMetadata,
      activeVisualCueReview(options.visualCueReviewManifest, problem.id),
    );
  }
  const googleDescriptor = {
    role: 'extension',
    roomId: 'problem-google-enhanced',
    source: path.join(roomRoot, 'variants/room-google-enhanced.png'),
    logicalPath: `memory-scenes/problems/${hero}/google-enhanced.webp`,
    target: path.join(outputRoot, hero, 'google-enhanced.webp'),
    allowResize: true,
    ...(extensionMetadata
      ? {
          metadata: {
            ...extensionMetadata,
            enrichment:
              'The same invariant unfolds across a deeper scene with action, changing state, and result.',
          },
        }
      : {}),
  };
  const googleRecord = path.join(roomRoot, 'variants/google-enhanced.json');
  const googlePrompt = path.join(roomRoot, 'variants/prompt-google-enhanced.md');
  const includeGoogle =
    existsSync(googleRecord) &&
    isGoogleRoomApproved(
      problem.id,
      parentDescriptor.source,
      googleDescriptor.source,
      googlePrompt,
      googleRecord,
    );
  const canonicalSources = new Set([
    parentDescriptor.source,
    extendedDescriptor.source,
    ...(includeVisualCue ? [visualCueDescriptor.source] : []),
    ...(includeGoogle ? [googleDescriptor.source] : []),
    ...(replacedSource ? [replacedSource] : []),
    ...(promotion
      ? readdirSync(path.join(roomRoot, 'variants'))
          .filter((name) => /^room-audit-scene-texture-v\d+\.png$/.test(name))
          .map((name) => path.join(roomRoot, 'variants', name))
      : []),
    ...(problem.id === twoSumProblemId
      ? readdirSync(path.join(roomRoot, 'variants'))
          .filter((name) => name.startsWith('room-visual-cue-') && name.endsWith('.png'))
          .map((name) => path.join(roomRoot, 'variants', name))
      : []),
  ]);
  const discoveredAlternates = alternateRoomDescriptors(
    roomRoot,
    hero,
    outputRoot,
    canonicalSources,
    extensionMetadata,
  ).filter(({ roomId }) => !isRetired(roomId));
  const { approved: alternateDescriptors, drafts: draftAlternates } =
    options.approvedAlternateSources
      ? selectApprovedAlternates(discoveredAlternates, options.approvedAlternateSources)
      : { approved: discoveredAlternates, drafts: [] };
  if (promotion?.roomId.startsWith('problem-alternate-')) {
    alternateDescriptors.push({
      role: 'extension',
      roomId: promotion.roomId,
      source: promotedSource,
      logicalPath: promotion.logicalPath,
      target: memoryLanguagePath('catalog/generated', promotion.logicalPath),
      allowResize: true,
      metadata: extensionMetadata,
    });
    alternateDescriptors.sort((a, b) => a.roomId.localeCompare(b.roomId));
  }
  if (promotion) {
    const selectedDescriptor = [
      parentDescriptor,
      extendedDescriptor,
      visualCueDescriptor,
      ...alternateDescriptors,
    ].find((descriptor) => descriptor.roomId === promotion.roomId);
    if (!selectedDescriptor || selectedDescriptor.logicalPath !== promotion.logicalPath) {
      throw new Error(`Reviewed scene texture has no matching room descriptor: ${problem.id}`);
    }
    selectedDescriptor.metadata = {
      ...selectedDescriptor.metadata,
      mnemonic: promotion.mnemonic,
      ...(selectedDescriptor.role === 'extension'
        ? {
            enrichment:
              selectedDescriptor.roomId === 'problem-visual-cue'
                ? activeReview?.metadata?.enrichment
                : room.oddity,
          }
        : {}),
    };
  }
  if (
    problem.id === twoSumProblemId &&
    (existsSync(extendedDescriptor.source) ||
      includeVisualCue ||
      includeGoogle ||
      alternateDescriptors.length !== 0)
  ) {
    throw new Error('Two Sum publishes only its selected key-cabinet room.');
  }
  const alternates = await Promise.all(alternateDescriptors.map(buildAsset));
  if (options.additiveVisualCues === true) {
    const refresh = options.refreshRoomIds?.has(problem.id) === true;
    const parent = isRetired('problem')
      ? null
      : refresh
        ? await buildAsset(parentDescriptor)
        : await buildPreservedTargetAsset(parentDescriptor);
    const extension =
      problem.id === twoSumProblemId || isRetired('problem-extended')
        ? null
        : refresh
          ? await buildAsset(extendedDescriptor)
          : await buildPreservedTargetAsset(extendedDescriptor);
    const visualCue =
      includeVisualCue && !isRetired('problem-visual-cue')
        ? await buildAsset(visualCueDescriptor)
        : null;
    const google = includeGoogle ? await buildAsset(googleDescriptor) : null;
    return {
      problem,
      canonicalLogicalPath: parentDescriptor.logicalPath,
      parent,
      extension,
      visualCue,
      google,
      alternates,
      draftAlternates,
    };
  }
  if (!isRetired('problem') && !existsSync(parentDescriptor.source)) {
    throw new Error(`Missing room image: ${parentDescriptor.source}`);
  }
  const parent = isRetired('problem') ? null : await buildAsset(parentDescriptor);
  const extension =
    !isRetired('problem-extended') && existsSync(extendedDescriptor.source)
      ? await buildAsset(extendedDescriptor)
      : null;
  const visualCue =
    includeVisualCue && !isRetired('problem-visual-cue')
      ? await buildAsset(visualCueDescriptor)
      : null;
  const google = includeGoogle ? await buildAsset(googleDescriptor) : null;
  return {
    problem,
    canonicalLogicalPath: parentDescriptor.logicalPath,
    parent,
    extension,
    visualCue,
    google,
    alternates,
    draftAlternates,
  };
}

function publishedRoom(asset) {
  return {
    role: asset.role,
    roomId: asset.roomId,
    logicalPath: asset.logicalPath,
    assetKey: asset.entry.key,
    sha256: asset.entry.sha256,
    dimensions: {
      width: asset.entry.width,
      height: asset.entry.height,
    },
    metadata: normalizePublishedRoomMetadata(asset.metadata, asset.role),
    ...(asset.source
      ? { sourceImagePath: workstationRelativePath(workstation, asset.source) }
      : {}),
  };
}

export function buildSelection(roomAssets) {
  const { problem, parent, extension, visualCue, google, alternates = [] } = roomAssets;
  const publishedRooms = [
    ...(visualCue ? [visualCue] : []),
    ...(parent ? [parent] : []),
    ...(extension ? [extension] : []),
    ...(google ? [google] : []),
    ...alternates,
  ].map(publishedRoom);
  const promotion = sceneTexturePromotions.get(problem.id);
  const selected = promotion
    ? [visualCue, parent, extension, google, ...alternates].find(
        (asset) => asset?.roomId === promotion.roomId,
      )
    : (visualCue ?? extension ?? parent ?? google ?? alternates[0]);
  if (!selected && publishedRooms.length) {
    throw new Error(`Problem ${problem.id} has no selected memory room.`);
  }
  return {
    itemId: problem.id,
    title: problem.title,
    courseId: problem.course.id,
    canonicalLogicalPath: roomAssets.canonicalLogicalPath ?? parent?.logicalPath,
    selectedRoomId: selected?.roomId ?? null,
    selectedVariant: !selected
      ? null
      : selected === visualCue
        ? 'visual-cue'
        : selected === extension
          ? 'extended'
          : selected === parent
            ? null
            : selected === google
              ? 'google-enhanced'
              : 'alternate',
    selectedLogicalPath: selected?.logicalPath ?? null,
    selectedAssetKey: selected?.entry.key ?? null,
    selectedCatalogEntry: selected?.entry ?? null,
    publishedRooms,
    roomLogicalPaths: publishedRooms.map((room) => room.logicalPath),
  };
}

function refreshPreservedRoomHashes(selection) {
  const publishedRooms = selection.publishedRooms.map((room) => {
    if (room.assetKey.endsWith(`.${room.sha256.slice(0, 12)}.webp`)) return room;
    const source = memoryLanguagePath('catalog/generated', room.logicalPath);
    const entry = catalogEntry(room.logicalPath, readFileSync(source));
    if (entry.key !== room.assetKey) {
      throw new Error(`Preserved room asset key does not match its WebP: ${room.logicalPath}`);
    }
    return { ...room, sha256: entry.sha256 };
  });
  return { ...selection, publishedRooms };
}

export function assertFinalRoomSet(roomAssetSets, retiredIds = new Set()) {
  if (roomAssetSets.length !== 381) {
    throw new Error(
      `Final Designed-Asset sync requires 381 problems; found ${roomAssetSets.length}.`,
    );
  }
  const missing = roomAssetSets.flatMap(
    ({ problem, parent, extension, visualCue, google, alternates = [] }) => {
      const problems = [];
      if (!parent && !retiredIds.has(`${problem.id}/problem`))
        problems.push(`${problem.id}/problem`);
      if (
        !extension &&
        problem.id !== twoSumProblemId &&
        !retiredIds.has(`${problem.id}/problem-extended`)
      )
        problems.push(`${problem.id}/problem-extended`);
      if (
        ![parent, extension, visualCue, google, ...alternates].some(Boolean) &&
        (!retiredIds.has(`${problem.id}/problem`) ||
          !retiredIds.has(`${problem.id}/problem-extended`))
      ) {
        problems.push(`${problem.id}/roomless`);
      }
      return problems;
    },
  );
  if (missing.length) {
    const preview = missing.slice(0, 10).join(', ');
    const suffix = missing.length > 10 ? `, ... +${missing.length - 10} more` : '';
    throw new Error(
      `Final Designed-Asset sync has ${missing.length} unapproved omissions: ${preview}${suffix}`,
    );
  }
}

export function assertSourceImageCoverage(
  roomAssetSets,
  sourceRoot,
  scanRoots = [path.join(sourceRoot, 'problems')],
  excludedSources = new Set(),
) {
  const published = new Set(
    roomAssetSets.flatMap(({ parent, extension, visualCue, google, alternates = [] }) =>
      [parent, extension, visualCue, google, ...alternates]
        .filter(Boolean)
        .map((asset) => asset.source),
    ),
  );
  const found = new Set();
  const visit = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const source = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'video') continue;
        visit(source);
      } else if (/\.(?:png|jpe?g|webp)$/i.test(entry.name)) found.add(source);
    }
  };
  for (const root of scanRoots) visit(root);
  const activeFound = new Set([...found].filter((source) => !excludedSources.has(source)));
  const missing = [...activeFound].filter((source) => !published.has(source));
  const unexpected = [...published].filter((source) => !found.has(source));
  if (missing.length || unexpected.length || published.size !== activeFound.size) {
    throw new Error(
      `Problem room source inventory has ${missing.length} unpublished and ${unexpected.length} missing images: ${missing
        .slice(0, 5)
        .map((source) => workstationRelativePath(sourceRoot, source))
        .join(', ')}`,
    );
  }
  return activeFound.size;
}

export function buildSelectionPolicy(roomAssetSets, currentPolicy = {}) {
  const selections = roomAssetSets.map(buildSelection);
  const intentionallyRetiredExtended =
    currentPolicy.retiredRoomIds instanceof Set ? currentPolicy.retiredRoomIds : new Set();
  const parentRoomsPublished = roomAssetSets.filter(({ parent }) => parent).length;
  const extendedRoomsPublished = roomAssetSets.filter(({ extension }) => extension).length;
  const visualCueRoomsPublished = roomAssetSets.filter(({ visualCue }) => visualCue).length;
  const googleRoomsPublished = roomAssetSets.filter(({ google }) => google).length;
  const alternateRoomsPublished = roomAssetSets.reduce(
    (count, { alternates = [] }) => count + alternates.length,
    0,
  );
  const problemsWithTwoPublishedRooms = selections.filter(
    ({ publishedRooms }) => publishedRooms.length === 2,
  ).length;
  const problemsWithThreePublishedRooms = selections.filter(
    ({ publishedRooms }) => publishedRooms.length === 3,
  ).length;
  const problemsWithFourPublishedRooms = selections.filter(
    ({ publishedRooms }) => publishedRooms.length === 4,
  ).length;
  return {
    schemaVersion: 2,
    reviewedAt: currentPolicy.reviewedAt || new Date().toISOString().slice(0, 10),
    sourceInventoryGeneratedAt: currentPolicy.sourceInventoryGeneratedAt,
    policy:
      'Every approved Designed-Asset problem image is published as a room. Approved visual cues remain the default where present; otherwise the extended, parent, or first alternate room is selected. Explicitly retired room images are excluded from source, catalog, and runtime inventories.',
    scope: {
      problemsAssigned: selections.length,
      parentRoomsPublished,
      extendedRoomsPublished,
      visualCueRoomsPublished,
      roomsPublished: selections.reduce(
        (count, selection) => count + selection.publishedRooms.length,
        0,
      ),
      alternateRoomsPublished,
      problemsWithTwoPublishedRooms,
      problemsWithThreePublishedRooms,
      ...(googleRoomsPublished || currentPolicy.scope?.googleRoomsPublished
        ? { googleRoomsPublished, problemsWithFourPublishedRooms }
        : {}),
      problemsPendingExtendedRoom: selections.filter(
        ({ itemId, publishedRooms }) =>
          itemId !== twoSumProblemId &&
          !publishedRooms.some(({ roomId }) => roomId === 'problem-extended') &&
          !intentionallyRetiredExtended.has(`${itemId}/problem-extended`),
      ).length,
      roomlessProblems: selections.filter(({ publishedRooms }) => publishedRooms.length === 0)
        .length,
      finalComplete: selections.every(({ itemId, publishedRooms }) =>
        publishedRooms.length === 0
          ? intentionallyRetiredExtended.has(`${itemId}/problem`) &&
            intentionallyRetiredExtended.has(`${itemId}/problem-extended`)
          : itemId === twoSumProblemId ||
            publishedRooms.some(({ roomId }) => roomId === 'problem-extended') ||
            intentionallyRetiredExtended.has(`${itemId}/problem-extended`),
      ),
    },
    selections,
  };
}

async function mapLimit(values, limit, mapper) {
  const results = new Array(values.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, values.length) }, async () => {
      while (cursor < values.length) {
        const index = cursor++;
        results[index] = await mapper(values[index], index);
      }
    }),
  );
  return results;
}

export async function main() {
  if (checkPublicationPolicy) {
    const summary = assertGeneratedVisualCuePublicationPolicy(
      readJson(visualCueReviewsPath),
      readJson(selectionsPath),
      readJson(runtimeSelectionsPath),
      readJson(catalogManifestPath),
    );
    console.log(
      `Designed-Asset publication policy is current (${summary.selections} selections; ${summary.approved} approved visual cues; ${summary.excluded} excluded).`,
    );
    return;
  }
  const problems = readJson(problemsPath);
  const rooms = readJson(roomsPath);
  const assetIndex = readJson(assetIndexPath);
  const roomExtensions = readJson(roomExtensionsPath);
  const visualCueReviewManifest = existsSync(visualCueReviewsPath)
    ? readJson(visualCueReviewsPath)
    : {};
  const retiredManifest = readJson(retiredRoomImagesPath);
  const retiredIds = retiredRoomIds(retiredManifest);
  assertRetiredRoomSourcesAbsent(retiredManifest, workstation);
  assertInventory(problems, rooms);
  validateMetadataAssetIndex(assetIndex);
  const currentPolicy = existsSync(selectionsPath) ? readJson(selectionsPath) : null;
  if (!Array.isArray(currentPolicy?.selections)) {
    throw new Error('Designed-Asset sync requires the existing published room selection policy.');
  }
  if (alternateMetadataOnly) {
    let matched = 0;
    const nextPolicy = {
      ...currentPolicy,
      selections: currentPolicy.selections.map((selection) => ({
        ...selection,
        publishedRooms: selection.publishedRooms.map((room) => {
          const method = alternateMethods[room.logicalPath];
          if (!method) return room;
          if (!room.roomId.startsWith('problem-alternate-implementation-v3')) {
            throw new Error(`Alternate method has unexpected room: ${room.roomId}`);
          }
          matched++;
          return { ...room, metadata: alternateRoomMetadata(room.metadata, method) };
        }),
      })),
    };
    if (matched !== Object.keys(alternateMethods).length) {
      throw new Error(
        `Expected ${Object.keys(alternateMethods).length} alternate methods, found ${matched}.`,
      );
    }
    const policyBytes = `${JSON.stringify(nextPolicy, null, 2)}\n`;
    const runtimeBytes = `${JSON.stringify(buildRuntimeSelectionIndex(nextPolicy), null, 2)}\n`;
    const stale =
      readFileSync(selectionsPath, 'utf8') !== policyBytes ||
      readFileSync(runtimeSelectionsPath, 'utf8') !== runtimeBytes;
    if (check && stale) throw new Error('Alternate method metadata is stale.');
    if (!check && stale) {
      writeFileSync(selectionsPath, policyBytes);
      writeFileSync(runtimeSelectionsPath, runtimeBytes);
    }
    console.log(
      `${matched} alternate method records ${stale ? (check ? 'stale' : 'updated') : 'current'}.`,
    );
    return;
  }
  const approvedAlternateSources = new Set(
    currentPolicy.selections.flatMap((selection) =>
      selection.publishedRooms
        .filter(({ roomId }) => roomId.startsWith('problem-alternate-'))
        .map(({ sourceImagePath }) => path.join(workstation, sourceImagePath)),
    ),
  );
  for (const sourceImagePath of approveAlternateArgs) {
    if (
      !/^problems\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+\/variants\/[a-z0-9][a-z0-9.-]*\.png$/.test(
        sourceImagePath,
      )
    ) {
      throw new Error(`Invalid alternate source path: ${sourceImagePath}`);
    }
    const source = path.join(workstation, sourceImagePath);
    if (!existsSync(source)) throw new Error(`Alternate source does not exist: ${sourceImagePath}`);
    approvedAlternateSources.add(source);
  }
  const roomById = new Map(rooms.map((room) => [room.id, room]));
  for (const roomId of refreshRoomIds ?? []) {
    if (!roomById.has(roomId)) throw new Error(`Unknown room id for refresh: ${roomId}`);
  }
  const selectedProblems = refreshRoomIds
    ? problems.filter((problem) => refreshRoomIds.has(problem.id))
    : problems;
  const roomAssetSets = await mapLimit(selectedProblems, 8, (problem) =>
    buildProblemRoomAssets(problem, roomById.get(problem.id), {
      assetIndex,
      roomExtension: roomExtensions.rooms?.[problem.id],
      visualCueReviewManifest,
      strict,
      additiveVisualCues,
      refreshRoomIds,
      retiredRoomIds: retiredIds,
      approvedAlternateSources,
    }),
  );
  const unmatchedApprovals = approveAlternateArgs.filter(
    (sourceImagePath) =>
      !roomAssetSets.some(({ alternates }) =>
        alternates.some(({ source }) => source === path.join(workstation, sourceImagePath)),
      ),
  );
  if (unmatchedApprovals.length) {
    throw new Error(`Alternate approval did not match a room: ${unmatchedApprovals.join(', ')}`);
  }
  if (strict && !refreshRoomIds) assertFinalRoomSet(roomAssetSets, retiredIds);
  const scanRoots = refreshRoomIds
    ? selectedProblems.map((problem) => {
        const room = roomById.get(problem.id);
        return path.join(workstation, 'problems', room.setting, room.kit, problem.id);
      })
    : undefined;
  const excludedSources = new Set(
    [...sceneTexturePromotions.values()].map((promotion) =>
      path.join(workstation, promotion.replacedSourceImagePath),
    ),
  );
  const draftAlternateSources = roomAssetSets.flatMap(({ draftAlternates }) =>
    draftAlternates.map(({ source }) => source),
  );
  for (const source of draftAlternateSources) excludedSources.add(source);
  for (const promotion of sceneTexturePromotions.values()) {
    const variants = path.dirname(path.join(workstation, promotion.sourceImagePath));
    for (const name of readdirSync(variants)) {
      if (
        /^room-audit-scene-texture-v\d+\.png$/.test(name) &&
        name !== path.basename(promotion.sourceImagePath)
      ) {
        excludedSources.add(path.join(variants, name));
      }
    }
  }
  const twoSumReviewVariants = path.join(
    workstation,
    'problems/key-cabinet/magnifying-glass/prep-arrays-two-sum/variants',
  );
  for (const name of readdirSync(twoSumReviewVariants)) {
    if (name.startsWith('room-visual-cue-') && name.endsWith('.png')) {
      excludedSources.add(path.join(twoSumReviewVariants, name));
    }
  }
  assertSourceImageCoverage(roomAssetSets, workstation, scanRoots, excludedSources);
  if (draftAlternateSources.length) {
    console.log(`Excluded ${draftAlternateSources.length} unapproved local alternate images.`);
  }

  const assets = roomAssetSets.flatMap(
    ({ parent, extension, visualCue, google, alternates = [] }) => [
      ...(parent ? [parent] : []),
      ...(extension ? [extension] : []),
      ...(visualCue ? [visualCue] : []),
      ...(google ? [google] : []),
      ...alternates,
    ],
  );
  const writableAssets = writableRoomAssets(roomAssetSets, { additiveVisualCues, refreshRoomIds });
  let nextPolicy;
  if (refreshRoomIds) {
    if (
      !Array.isArray(currentPolicy.selections) ||
      currentPolicy.selections.length !== problems.length
    ) {
      throw new Error('Targeted room refresh requires the current complete selection policy.');
    }
    const replacements = new Map(
      roomAssetSets.map((assets) => [assets.problem.id, buildSelection(assets)]),
    );
    nextPolicy = {
      ...currentPolicy,
      selections: currentPolicy.selections.map((selection) => {
        const replacement = replacements.get(selection.itemId);
        if (!replacement) return refreshPreservedRoomHashes(selection);
        const roomIds = (rooms) => rooms.map((room) => room.roomId).join(',');
        if (
          selection.selectedRoomId !== replacement.selectedRoomId ||
          roomIds(selection.publishedRooms) !== roomIds(replacement.publishedRooms)
        ) {
          throw new Error(
            `Targeted refresh cannot change published rooms for ${selection.itemId}.`,
          );
        }
        return replacement;
      }),
    };
    if (
      roomAssetSets.some(
        (assets) =>
          !currentPolicy.selections.some((selection) => selection.itemId === assets.problem.id),
      )
    ) {
      throw new Error('Targeted room refresh cannot add a problem to the selection policy.');
    }
  } else {
    nextPolicy = buildSelectionPolicy(roomAssetSets, {
      ...currentPolicy,
      retiredRoomIds: retiredIds,
    });
  }
  const policyBytes = `${JSON.stringify(nextPolicy, null, 2)}\n`;
  const runtimeSelectionBytes = `${JSON.stringify(buildRuntimeSelectionIndex(nextPolicy), null, 2)}\n`;

  const stale = [];
  for (const asset of writableAssets) {
    const current = existsSync(asset.target) ? readFileSync(asset.target) : null;
    if (!current || !current.equals(asset.bytes)) stale.push(asset.target);
  }
  const currentPolicyBytes = existsSync(selectionsPath) ? readFileSync(selectionsPath, 'utf8') : '';
  const policyStale = currentPolicyBytes !== policyBytes;
  const currentRuntimeSelectionBytes = existsSync(runtimeSelectionsPath)
    ? readFileSync(runtimeSelectionsPath, 'utf8')
    : '';
  const runtimeSelectionStale = currentRuntimeSelectionBytes !== runtimeSelectionBytes;
  const extensionCount = nextPolicy.scope.extendedRoomsPublished;
  const visualCueCount = nextPolicy.scope.visualCueRoomsPublished;

  if (progress && !check) {
    console.log(
      `Designed-Asset room progress: ${extensionCount}/381 extensions; ${visualCueCount} visual cues; ${assets.length} source assets; ${stale.length} stale targets; policy ${policyStale ? 'stale' : 'current'}.`,
    );
    return;
  }

  if (check) {
    console.log(
      `Designed-Asset room progress: ${extensionCount}/381 extensions; ${visualCueCount} visual cues; ${assets.length} source assets.`,
    );
    if (stale.length || policyStale || runtimeSelectionStale) {
      if (stale.length) {
        console.error(`Stale Designed-Asset room assets: ${stale.length}`);
        for (const target of stale) console.error(`  ${path.relative(repoRoot, target)}`);
      }
      if (policyStale) {
        console.error(
          `Stale problem-room selection policy: ${path.relative(repoRoot, selectionsPath)}`,
        );
        const previousSelections = new Map(
          currentPolicy.selections.map((selection) => [selection.itemId, selection]),
        );
        const changed = nextPolicy.selections.filter(
          (selection) =>
            JSON.stringify(selection) !== JSON.stringify(previousSelections.get(selection.itemId)),
        );
        if (changed.length) {
          console.error(
            `  Changed problems (${changed.length}): ${changed
              .slice(0, 20)
              .map(({ itemId }) => itemId)
              .join(', ')}`,
          );
        }
      }
      if (runtimeSelectionStale)
        console.error(
          `Stale problem-room runtime selection index: ${path.relative(repoRoot, runtimeSelectionsPath)}`,
        );
      process.exitCode = 1;
    } else {
      console.log(
        `Designed-Asset rooms are current (${assets.length} assets; ${extensionCount}/381 extensions; ${visualCueCount} visual cues).`,
      );
    }
    return;
  }

  const staleSet = new Set(stale);
  for (const asset of writableAssets) {
    if (!staleSet.has(asset.target)) continue;
    mkdirSync(path.dirname(asset.target), { recursive: true });
    writeFileSync(asset.target, asset.bytes);
  }
  if (policyStale) {
    mkdirSync(path.dirname(selectionsPath), { recursive: true });
    writeFileSync(selectionsPath, policyBytes, 'utf8');
  }
  if (runtimeSelectionStale) {
    mkdirSync(path.dirname(runtimeSelectionsPath), { recursive: true });
    writeFileSync(runtimeSelectionsPath, runtimeSelectionBytes, 'utf8');
  }
  console.log(
    `Synced ${stale.length}/${writableAssets.length} Designed-Asset room assets; ${extensionCount}/381 extensions and ${visualCueCount} visual cues available; policy ${policyStale ? 'updated' : 'unchanged'}.`,
  );
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : null;
if (invokedPath === fileURLToPath(import.meta.url)) await main();
