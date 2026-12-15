import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryLanguagePath, requireMemoryLanguage } from '../web/scripts/lib/memoryLanguage.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const releaseDir = path.join(root, 'web/content/big-o-city-release');
const pinPath = path.join(releaseDir, 'pin.json');
const manifestPath = path.join(releaseDir, 'manifest.json');
const grammarPath = path.join(releaseDir, 'grammar.md');
// The grammar the Big O City module serves is the pinned copy. Its data/rooms.json is
// Learn's own index (Learn's room pictures and approved public cues), not a city file.
const servedGrammarPath = path.join(
  root,
  'web/public/erp-apps/big-o-city/content/memory-language/grammar.md',
);
const selectionPath = existsSync(
  path.resolve(root, 'packages/shared/src/assets/problem-room-selections.json'),
)
  ? path.resolve(root, 'packages/shared/src/assets/problem-room-selections.json')
  : path.join(root, 'node_modules/@linearbits/shared/dist/assets/problem-room-selections.json');
const reviewPath = memoryLanguagePath('catalog/designed/problems/visual-cue-reviews.json');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function isReviewedLearnRoomAdvance(selected, published, review) {
  const replacement = review?.replacement;
  const cue = selected.publishedRooms.find((room) => room.roomId === 'problem-visual-cue');
  if (
    selected.selectedRoomId !== published.selectedRoomId ||
    replacement?.state !== 'approved' ||
    replacement.roomId !== selected.itemId ||
    cue?.sourceImagePath !== replacement.imagePath
  )
    return false;
  const pinnedById = new Map(published.images.map((image) => [image.roomId, image]));
  return (
    published.images.every(
      (image) =>
        image.roomId === 'problem-visual-cue' ||
        selected.publishedRooms.some(
          (room) => room.roomId === image.roomId && room.assetKey === image.assetKey,
        ),
    ) &&
    selected.publishedRooms.every(
      (room) =>
        pinnedById.has(room.roomId) ||
        (room.roomId.startsWith('problem-alternate-') &&
          room.sourceImagePath?.includes(`/${selected.itemId}/variants/`)),
    )
  );
}

export function checkPinnedBigOCityRelease() {
  if (!existsSync(pinPath)) return null;
  const pin = JSON.parse(readFileSync(pinPath, 'utf8'));
  if (
    pin.repository !== 'LinearBits/linear-memory-language-oss' ||
    pin.path !== 'city' ||
    !/^[a-f0-9]{40}$/.test(pin.commit)
  ) {
    throw new Error('Invalid Big O City public release pin');
  }
  const manifestBytes = readFileSync(manifestPath);
  const grammarBytes = readFileSync(grammarPath);
  if (sha256(manifestBytes) !== pin.manifestSha256 || sha256(grammarBytes) !== pin.grammarSha256) {
    throw new Error('Big O City release snapshot differs from its pinned digests');
  }
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  const selection = JSON.parse(readFileSync(selectionPath, 'utf8'));
  const publishedSelections = selection.selections.filter((room) => room.publishedRooms.length > 0);
  if (
    manifest.rooms.length !== 380 ||
    selection.selections.length !== 381 ||
    publishedSelections.length !== manifest.rooms.length ||
    manifest.rooms.reduce((count, room) => count + room.images.length, 0) !== 476
  ) {
    throw new Error('Big O City release has incomplete room coverage');
  }
  const publicById = new Map(manifest.rooms.map((room) => [room.itemId, room]));
  let reviews;
  for (const selected of selection.selections) {
    const published = publicById.get(selected.itemId);
    if (selected.publishedRooms.length === 0) {
      if (published || selected.selectedRoomId !== null) {
        throw new Error(`Big O City release still publishes retired room ${selected.itemId}`);
      }
      continue;
    }
    if (!published || published.selectedRoomId !== selected.selectedRoomId) {
      throw new Error(`Big O City release differs from Learn room ${selected.itemId}`);
    }
    const keysByRoom = new Map(published.images.map((image) => [image.roomId, image.assetKey]));
    if (
      published.images.length !== selected.publishedRooms.length ||
      selected.publishedRooms.some((room) => keysByRoom.get(room.roomId) !== room.assetKey)
    ) {
      requireMemoryLanguage('The Big O City release check');
      reviews ??= JSON.parse(readFileSync(reviewPath, 'utf8')).reviews;
      const replacement = reviews[selected.itemId]?.replacement;
      if (
        !isReviewedLearnRoomAdvance(selected, published, reviews[selected.itemId]) ||
        sha256(readFileSync(memoryLanguagePath('catalog/designed', replacement.imagePath))) !==
          replacement.imageSha256
      ) {
        throw new Error(`Big O City CDN keys differ for ${selected.itemId}`);
      }
    }
  }
  const grammarFile = manifest.files.find(
    (file) => file.path === 'content/memory-language/grammar.md',
  );
  if (grammarFile?.sha256 !== pin.grammarSha256) {
    throw new Error('Big O City grammar differs from its public manifest');
  }
  if (
    !existsSync(servedGrammarPath) ||
    sha256(readFileSync(servedGrammarPath)) !== pin.grammarSha256
  ) {
    throw new Error('The served Big O City grammar differs from its pinned release');
  }
  return { pin, manifest };
}

function committedFile(source, commit, file) {
  return execFileSync('git', ['-C', source, 'show', `${commit}:${file}`], {
    maxBuffer: 10 * 1024 * 1024,
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const release = checkPinnedBigOCityRelease();
    if (!release) throw new Error('Big O City public release is not pinned');
    console.log(
      `Big O City release ${release.pin.commit} covers 381 Learn problem IDs, including reviewed room advances`,
    );
  } else {
    const source = requireMemoryLanguage('npm run big-o-city:import');
    // `--commit <sha>` pins that memory-language commit instead of HEAD.
    const at = process.argv.indexOf('--commit');
    const revision = at === -1 ? 'HEAD' : process.argv[at + 1];
    const revParse = ['-C', source, 'rev-parse', '--verify', `${revision}^{commit}`];
    const commit = execFileSync('git', revParse, { encoding: 'utf8' }).trim();
    const manifestBytes = committedFile(source, commit, 'city/content/manifest.json');
    const grammarBytes = committedFile(source, commit, 'city/content/memory-language/grammar.md');
    const pin = {
      repository: 'LinearBits/linear-memory-language-oss',
      path: 'city',
      commit,
      manifestSha256: sha256(manifestBytes),
      grammarSha256: sha256(grammarBytes),
    };
    mkdirSync(releaseDir, { recursive: true });
    writeFileSync(manifestPath, manifestBytes);
    writeFileSync(grammarPath, grammarBytes);
    mkdirSync(path.dirname(servedGrammarPath), { recursive: true });
    writeFileSync(servedGrammarPath, grammarBytes);
    writeFileSync(pinPath, `${JSON.stringify(pin, null, 2)}\n`);
    checkPinnedBigOCityRelease();
    console.log(`Pinned Big O City public release ${commit}`);
  }
}
