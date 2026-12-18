import { activeVisualCueReview, reviewedVisualCueFields } from './designed-room-metadata.mjs';

export function buildRuntimeSelectionIndex(selectionPolicy) {
  return {
    schemaVersion: 1,
    selections: selectionPolicy.selections.map((selection) => [
      selection.itemId,
      selection.selectedRoomId,
      selection.publishedRooms.map((room) => [room.role, room.roomId, room.logicalPath]),
    ]),
  };
}

export function assertGeneratedVisualCuePublicationPolicy(
  reviewManifest,
  selectionPolicy,
  runtimeSelectionIndex,
  catalogManifest,
) {
  if (
    reviewManifest?.schemaVersion !== 1 ||
    reviewManifest?.contract?.defaultPublicationState !== 'excluded' ||
    reviewManifest?.contract?.publishableState !== 'approved'
  ) {
    throw new Error('Visual-cue review manifest does not enforce the approved-only policy.');
  }
  const reviews = reviewManifest.reviews;
  if (!reviews || Array.isArray(reviews) || typeof reviews !== 'object') {
    throw new Error('Visual-cue reviews must be keyed by room id.');
  }
  const reviewEntries = Object.entries(reviews);
  const candidateCount =
    reviewEntries.length + reviewEntries.filter(([, review]) => review?.replacement).length;
  if (reviewManifest.contract.expectedSources !== candidateCount) {
    throw new Error('Visual-cue review count does not match expectedSources.');
  }
  const approvedIds = new Set();
  for (const [roomId, review] of reviewEntries) {
    if (review?.roomId !== roomId || !['approved', 'rejected'].includes(review?.state)) {
      throw new Error(`Invalid visual-cue review for ${roomId}.`);
    }
    if (review.replacement && review.state !== 'rejected') {
      throw new Error(`Visual-cue replacement requires a rejected original: ${roomId}.`);
    }
    const activeReview = activeVisualCueReview(reviewManifest, roomId);
    if (
      activeReview?.roomId !== roomId ||
      !['approved', 'rejected'].includes(activeReview?.state)
    ) {
      throw new Error(`Invalid active visual-cue review for ${roomId}.`);
    }
    if (activeReview.state === reviewManifest.contract.publishableState) {
      if (!reviewedVisualCueFields(activeReview)) {
        throw new Error(`Approved visual cue has no reviewed metadata: ${roomId}.`);
      }
      approvedIds.add(roomId);
    }
  }

  const selections = selectionPolicy?.selections;
  if (!Array.isArray(selections) || selections.length !== 381) {
    throw new Error(`Expected 381 generated room selections, found ${selections?.length ?? 0}.`);
  }
  const catalogAssets = catalogManifest?.assets;
  if (!catalogAssets || Array.isArray(catalogAssets) || typeof catalogAssets !== 'object') {
    throw new Error('Generated catalog manifest must contain an assets object.');
  }
  const selectionIds = new Set();
  const publishedCuePaths = new Set();
  let parentCount = 0;
  let extensionCount = 0;
  for (const selection of selections) {
    if (!selection?.itemId || selectionIds.has(selection.itemId)) {
      throw new Error(
        `Generated room selection has a missing or duplicate item id: ${selection?.itemId}.`,
      );
    }
    selectionIds.add(selection.itemId);
    const publishedRooms = Array.isArray(selection.publishedRooms) ? selection.publishedRooms : [];
    const parents = publishedRooms.filter(({ roomId }) => roomId === 'problem');
    const extensions = publishedRooms.filter(({ roomId }) => roomId === 'problem-extended');
    const visualCues = publishedRooms.filter(({ roomId }) => roomId === 'problem-visual-cue');
    if (
      parents.length > 1 ||
      extensions.length > 1 ||
      (!publishedRooms.length && selection.selectedRoomId !== null)
    ) {
      throw new Error(
        `Generated room selection ${selection.itemId} has an invalid parent or extension count.`,
      );
    }
    parentCount += parents.length;
    extensionCount += extensions.length;
    const approved = approvedIds.has(selection.itemId);
    if (approved) {
      const fields = reviewedVisualCueFields(
        activeVisualCueReview(reviewManifest, selection.itemId),
      );
      if (
        visualCues[0]?.metadata?.mnemonic !== fields.mnemonic ||
        visualCues[0]?.metadata?.enrichment !== fields.enrichment ||
        (fields.characters &&
          JSON.stringify(visualCues[0]?.metadata?.characters) !== JSON.stringify(fields.characters))
      ) {
        throw new Error(
          `Generated visual-cue metadata disagrees with review for ${selection.itemId}.`,
        );
      }
    }
    if (
      (approved &&
        (visualCues.length !== 1 ||
          selection.selectedRoomId !== 'problem-visual-cue' ||
          selection.selectedVariant !== 'visual-cue')) ||
      (!approved &&
        (visualCues.length !== 0 ||
          selection.selectedRoomId === 'problem-visual-cue' ||
          selection.selectedVariant === 'visual-cue'))
    ) {
      throw new Error(
        `Generated visual-cue publication disagrees with review state for ${selection.itemId}.`,
      );
    }
    for (const room of publishedRooms) {
      const entry = catalogAssets[room.logicalPath];
      if (!entry || entry.key !== room.assetKey || entry.sha256 !== room.sha256) {
        throw new Error(`Generated catalog entry disagrees with ${room.logicalPath}.`);
      }
    }
    for (const room of visualCues) publishedCuePaths.add(room.logicalPath);
  }
  for (const roomId of approvedIds) {
    if (!selectionIds.has(roomId))
      throw new Error(`Approved visual cue has no room selection: ${roomId}.`);
  }
  const catalogCuePaths = Object.keys(catalogAssets).filter(
    (logicalPath) =>
      logicalPath.endsWith('/visual-cue.webp') && !logicalPath.includes('/alternate/'),
  );
  if (
    catalogCuePaths.length !== publishedCuePaths.size ||
    catalogCuePaths.some((logicalPath) => !publishedCuePaths.has(logicalPath))
  ) {
    throw new Error('Generated catalog contains visual cues outside the approved selections.');
  }
  if (
    parentCount !== selectionPolicy.scope?.parentRoomsPublished ||
    extensionCount !== selectionPolicy.scope?.extendedRoomsPublished ||
    selectionPolicy.scope?.visualCueRoomsPublished !== approvedIds.size
  ) {
    throw new Error('Generated room publication counts disagree with the strict review policy.');
  }
  if (
    JSON.stringify(runtimeSelectionIndex) !==
    JSON.stringify(buildRuntimeSelectionIndex(selectionPolicy))
  ) {
    throw new Error('Generated runtime room selections are stale.');
  }
  return {
    selections: selections.length,
    approved: approvedIds.size,
    excluded: 381 - approvedIds.size,
  };
}

export function writableRoomAssets(roomAssetSets, options = {}) {
  return roomAssetSets.flatMap(
    ({ problem, parent, extension, visualCue, google, alternates = [] }) =>
      options.additiveVisualCues === true
        ? [
            ...(options.refreshRoomIds?.has(problem.id) ? [parent, extension].filter(Boolean) : []),
            ...(visualCue ? [visualCue] : []),
            ...(google ? [google] : []),
            ...alternates,
          ]
        : [parent, extension, visualCue, google, ...alternates].filter(Boolean),
  );
}
