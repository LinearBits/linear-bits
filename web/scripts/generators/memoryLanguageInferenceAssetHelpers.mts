const sectionFiles: Readonly<Record<string, string>> = {
  '1': '01-1-prime-rules.md',
  '2': '02-2-the-room-sentence.md',
  '3': '03-3-owners-beacons-the-free-cast.md',
  '3a': '04-3a-the-gear-law.md',
  '3b': '05-3b-the-light-law.md',
  '4': '06-4-choosing-the-anchor.md',
  '5': '07-5-settings-lexicon.md',
  '5a': '08-5a-mandated-analogies.md',
  '5b': '09-5b-the-house-the-route.md',
  '6': '10-6-data-staging.md',
  '7': '11-7-difficulty-tint.md',
  '7a': '12-7a-complexity.md',
  '8': '13-8-the-oddity.md',
  '8a': '14-8a-the-emotional-score.md',
  '8b': '15-8b-the-trap-door.md',
  '9': '16-9-composition-readability.md',
  '10': '17-10-the-encoder.md',
  '11': '18-11-worked-examples.md',
  '12': '19-12-prompt-assembly.md',
  '13': '20-13-qa-checklist.md',
  '14': '21-14-roster-notes-open-slots-owner-decisions.md',
  '15': '22-15-the-retrieval-loop.md',
};

export function splitMirror(markdown: string): Map<string, string> {
  const result = new Map<string, string>();
  let current = '00-intro.md';
  let lines: string[] = [];
  let fenced = false;
  const flush = () => result.set(current, `${lines.join('\n').trimEnd()}\n`);
  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const heading = !fenced ? /^## (\d+[a-z]?)\.?\s+/.exec(line) : null;
    const amendment = !fenced && line.trim() === '**Amendment log:**';
    if (heading || amendment) {
      flush();
      current = amendment
        ? '23-log-amendment-log.md'
        : (sectionFiles[heading![1]!] ?? `section-${heading![1]!}.md`);
      if (result.has(current)) throw new Error(`Duplicate mirror section: ${current}`);
      lines = [];
    }
    lines.push(line);
  }
  flush();
  return result;
}

export function mergeInferenceIndex(
  assetIndex: Record<string, unknown>,
  entries: readonly Record<string, unknown>[],
): Record<string, unknown> {
  const photosById = new Map<string, unknown[]>();
  for (const row of Array.isArray(assetIndex.inferenceCues) ? assetIndex.inferenceCues : []) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const { id, photos } = row as Record<string, unknown>;
    if (typeof id === 'string' && Array.isArray(photos)) photosById.set(id, photos);
  }
  return {
    ...assetIndex,
    inferenceCues: entries.map((entry) => {
      const photos = typeof entry.id === 'string' ? photosById.get(entry.id) : undefined;
      return photos ? { ...entry, photos } : entry;
    }),
  };
}
