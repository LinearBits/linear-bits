#!/usr/bin/env node
/**
 * Export frontend browse taxonomy (tracks + categories).
 *
 * npm run export-browse-taxonomy writes the backend fallback.
 * npm run export-browse-taxonomy -- --sql emits SQL instead.
 * npm run check-browse-taxonomy verifies the fallback.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, TRACKS } from '@/content/taxonomy.data';
import { assertContentSiblingsPinned } from '../../../scripts/lib/siblingPins.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const backendRoot = process.env.LINEAR_PAD_BACKEND_ROOT?.trim() || join(root, 'backend');
const outPath = join(backendRoot, 'internal/domains/learning/content/browse_taxonomy.json');
const asSql = process.argv.includes('--sql');
const check = process.argv.includes('--check');

if (asSql && check) throw new Error('--sql and --check cannot be combined');
assertContentSiblingsPinned('export-browse-taxonomy');

function sqlStr(s) {
  if (s == null || s === '') return 'null';
  return `'${String(s).replace(/'/g, "''")}'`;
}

function sqlArr(arr) {
  if (!arr || !arr.length) return 'null';
  return `ARRAY[${arr.map(sqlStr).join(', ')}]::text[]`;
}

function emitSql(tracks, categories) {
  const lines = [
    '-- Seed generated from taxonomy.data.ts — regenerate via:',
    '--   npm --prefix web run --silent export-browse-taxonomy -- --sql',
  ];
  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i];
    lines.push(
      `insert into public.browse_tracks (id, title, summary, icon, sort_order) values (${sqlStr(t.id)}, ${sqlStr(t.title)}, ${sqlStr(t.summary)}, ${sqlStr(t.icon)}, ${i}) on conflict (id) do update set title = excluded.title, summary = excluded.summary, icon = excluded.icon, sort_order = excluded.sort_order;`,
    );
  }
  for (let i = 0; i < categories.length; i++) {
    const c = categories[i];
    lines.push(
      `insert into public.browse_categories (id, title, summary, description, icon, sort_order) values (${sqlStr(c.id)}, ${sqlStr(c.title)}, ${sqlStr(c.summary ?? null)}, ${sqlStr(c.description ?? null)}, ${sqlStr(c.icon ?? null)}, ${i}) on conflict (id) do update set title = excluded.title, summary = excluded.summary, description = excluded.description, icon = excluded.icon, sort_order = excluded.sort_order;`,
    );
    for (let j = 0; j < (c.sources || []).length; j++) {
      const s = c.sources[j];
      lines.push(
        `insert into public.browse_category_sources (category_id, course_id, topic_ids, sort_order) values (${sqlStr(c.id)}, ${sqlStr(s.courseId)}, ${sqlArr(s.topicIds)}, ${j}) on conflict (category_id, course_id) do update set topic_ids = excluded.topic_ids, sort_order = excluded.sort_order;`,
      );
    }
  }
  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i];
    for (let j = 0; j < (t.categoryIds || []).length; j++) {
      lines.push(
        `insert into public.browse_track_categories (track_id, category_id, sort_order) values (${sqlStr(t.id)}, ${sqlStr(t.categoryIds[j])}, ${j}) on conflict (track_id, category_id) do update set sort_order = excluded.sort_order;`,
      );
    }
  }
  return `${lines.join('\n')}\n`;
}

function validate(tracks, categories) {
  if (!tracks.length || !categories.length) {
    throw new Error('browse taxonomy must contain tracks and categories');
  }
  const categoryIds = new Set();
  for (const category of categories) {
    if (!category.id || categoryIds.has(category.id)) {
      throw new Error(`blank or duplicate browse category id: ${category.id || '<blank>'}`);
    }
    categoryIds.add(category.id);
    if (!['problems', 'curriculum'].includes(category.itemMode)) {
      throw new Error(`browse category "${category.id}" has an invalid item mode`);
    }
    if (!['teach-practice-assess', 'lesson-only'].includes(category.curriculumContract)) {
      throw new Error(`browse category "${category.id}" has an invalid curriculum contract`);
    }
    const courseIds = new Set();
    for (const source of category.sources || []) {
      if (!source.courseId) {
        throw new Error(`browse category "${category.id}" has a source without a course id`);
      }
      if (courseIds.has(source.courseId)) {
        throw new Error(`browse category "${category.id}" repeats course "${source.courseId}"`);
      }
      courseIds.add(source.courseId);
    }
  }
  const trackIds = new Set();
  for (const track of tracks) {
    if (!track.id || trackIds.has(track.id)) {
      throw new Error(`blank or duplicate browse track id: ${track.id || '<blank>'}`);
    }
    trackIds.add(track.id);
    const seen = new Set();
    for (const categoryId of track.categoryIds || []) {
      if (!categoryIds.has(categoryId)) {
        throw new Error(`browse track "${track.id}" references unknown category "${categoryId}"`);
      }
      if (seen.has(categoryId)) {
        throw new Error(`browse track "${track.id}" repeats category "${categoryId}"`);
      }
      seen.add(categoryId);
    }
  }
}

const tracks = TRACKS;
const categories = CATEGORIES.map(
  ({ id, title, summary, description, icon, itemMode, curriculumContract, sources }) => ({
    id,
    title,
    ...(summary ? { summary } : {}),
    ...(description ? { description } : {}),
    ...(icon ? { icon } : {}),
    itemMode: itemMode ?? 'problems',
    curriculumContract: curriculumContract ?? 'teach-practice-assess',
    sources,
  }),
);
validate(tracks, categories);

if (asSql) {
  process.stdout.write(emitSql(tracks, categories));
  console.error(
    `export-browse-taxonomy: ${tracks.length} tracks, ${categories.length} categories → SQL seed`,
  );
} else {
  const payload = { tracks, categories };
  const rendered = `${JSON.stringify(payload, null, 2)}\n`;
  if (check) {
    const current = existsSync(outPath) ? readFileSync(outPath, 'utf8') : '';
    if (current !== rendered) {
      console.error('browse_taxonomy.json is stale. Run `npm run export-browse-taxonomy`.');
      process.exitCode = 1;
    } else {
      console.log('browse_taxonomy.json is up to date.');
    }
  } else {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, rendered);
    console.log(
      `export-browse-taxonomy: ${payload.tracks.length} tracks, ${payload.categories.length} categories → ${outPath}`,
    );
  }
}
