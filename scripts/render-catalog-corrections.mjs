#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryLanguagePath } from '../web/scripts/lib/memoryLanguage.mjs';
import sharp from 'sharp';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = memoryLanguagePath('catalog/source-corrections');
const generated = memoryLanguagePath('catalog/generated');
const scenes = path.join(generated, 'memory-scenes');
const temporary = mkdtempSync(path.join(tmpdir(), 'catalog-corrections-'));

function ffmpeg(args) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
    encoding: 'utf8',
  });
  if (result.error || result.status !== 0) {
    throw new Error(`ffmpeg failed: ${result.error?.message ?? result.stderr}`);
  }
}

function animate(still, stem) {
  const png = path.join(temporary, `${path.basename(stem)}.png`);
  return sharp(still)
    .png()
    .toFile(png)
    .then(() => {
      const motion =
        "zoompan=z='min(zoom+0.0006,1.04)':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'";
      ffmpeg([
        '-loop',
        '1',
        '-framerate',
        '12',
        '-i',
        png,
        '-vf',
        `${motion}:s=480x270:fps=12`,
        '-frames:v',
        '36',
        '-loop',
        '0',
        `${stem}.gif`,
      ]);
      ffmpeg([
        '-loop',
        '1',
        '-framerate',
        '24',
        '-i',
        png,
        '-vf',
        `${motion}:s=1376x768:fps=24,format=yuv420p`,
        '-frames:v',
        '72',
        '-an',
        '-c:v',
        'libx264',
        '-crf',
        '21',
        '-movflags',
        '+faststart',
        `${stem}.mp4`,
      ]);
    });
}

try {
  const graphStem = path.join(scenes, 'algorithms-house/graphs-intro');
  const stringStem = path.join(scenes, 'data-structures-cabin/string');
  mkdirSync(path.dirname(graphStem), { recursive: true });
  mkdirSync(path.dirname(stringStem), { recursive: true });
  copyFileSync(path.join(source, 'graphs-intro-base.webp'), `${graphStem}.webp`);

  const letters = ['H', 'E', 'L', 'L', 'O'];
  const centers = [224, 459, 688, 918, 1154];
  const labels = letters
    .map(
      (letter, index) =>
        `<text x="${centers[index]}" y="545" text-anchor="middle" font-family="Arial, sans-serif" font-size="105" font-weight="700" fill="#ffffff" stroke="#173b6c" stroke-width="2" paint-order="stroke">${letter}</text>`,
    )
    .join('');
  const overlay = Buffer.from(
    `<svg width="1376" height="768" xmlns="http://www.w3.org/2000/svg">${labels}</svg>`,
  );
  await sharp(path.join(source, 'string-base.webp'))
    .composite([{ input: overlay }])
    .webp({ quality: 92 })
    .toFile(`${stringStem}.webp`);

  const character = path.join(generated, 'learn-scenes/characters/strings-buffer-ribbons.webp');
  const city = path.join(generated, 'pattern-verse/city-room-samples/string-workshop-buffer.webp');
  mkdirSync(path.dirname(character), { recursive: true });
  mkdirSync(path.dirname(city), { recursive: true });
  await sharp(`${stringStem}.webp`)
    .resize(1024, 571, { fit: 'cover' })
    .webp({ quality: 88 })
    .toFile(character);
  copyFileSync(`${stringStem}.webp`, city);

  await animate(`${graphStem}.webp`, graphStem);
  await animate(`${stringStem}.webp`, stringStem);
  console.log('Rendered corrected Graphs intro and String catalog variants.');
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
