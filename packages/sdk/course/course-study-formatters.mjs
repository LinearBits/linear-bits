export function plainText(value) {
  return String(value ?? '')
    .replace(/\[\[[a-z]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/==([^=]+)==/g, '$1')
    .replace(/_([^_\n]+)_/g, '$1')
    .trim();
}

export function slug(value) {
  return (
    String(value ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'term'
  );
}

export function formatCheatSheetMarkdown(studyData) {
  const lines = [
    `# ${studyData.courseTitle} — Master Cheat Sheet`,
    '',
    studyData.courseSummary ? `> ${studyData.courseSummary}\n` : '',
    `Topics: ${studyData.stats.topics} | Lessons: ${studyData.stats.lessons} | Practice: ${studyData.stats.problems} | Flashcards: ${studyData.stats.flashcards} | Glossary: ${studyData.stats.glossaryTerms}`,
    '',
  ];
  for (const section of studyData.cheatsheet.sections) {
    lines.push(`## ${section.topicTitle}`);
    if (section.summary) lines.push('', section.summary);
    if (section.definitions.length > 0) {
      lines.push('', '### Core Definitions');
      for (const def of section.definitions) {
        const ex = def.examples.length ? ` (e.g., \`${def.examples.join('`, `')}\`)` : '';
        lines.push(`- **${def.term}**: ${def.summary}${ex}`);
      }
    }
    if (section.rules.length > 0) {
      lines.push('', '### Key Invariants & Rules of Thumb');
      for (const rule of section.rules) {
        lines.push(`- ${rule.text}`);
      }
    }
    lines.push('');
  }
  for (const deck of studyData.cheatsheet.referenceDecks ?? []) {
    lines.push(`## ${deck.title}`, '', deck.summary, '');
    for (const card of deck.cards ?? []) {
      lines.push(`### ${card.title}${card.complexity ? ` — ${card.complexity}` : ''}`);
      if (card.signature) lines.push(`\`${card.signature}\``);
      for (const rule of card.rules ?? []) lines.push(`- ${rule}`);
      if (card.gotcha) lines.push(`- **Gotcha:** ${card.gotcha}`);
      lines.push('');
    }
  }
  return `${lines
    .filter((line, i, arr) => !(line === '' && arr[i - 1] === ''))
    .join('\n')
    .trim()}\n`;
}

export function formatGlossaryMarkdown(studyData) {
  const lines = [
    `# ${studyData.courseTitle} — A–Z Glossary (${studyData.glossary.length} terms)`,
    '',
  ];
  for (const entry of studyData.glossary) {
    const ex = entry.examples?.length ? ` — Examples: \`${entry.examples.join('`, `')}\`` : '';
    lines.push(`- **${entry.term}** (*${entry.topicTitle}*): ${entry.summary}${ex}`);
  }
  return `${lines.join('\n')}\n`;
}

export function formatAnkiTsv(studyData) {
  const clean = (text) =>
    String(text ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('\t', '  ')
      .replace(/\r\n?|\n/g, '<br>');
  const rows = [
    '#separator:tab',
    '#html:true',
    `#deck:${String(studyData.courseTitle ?? '')
      .replace(/\s+/g, ' ')
      .trim()}`,
    ...studyData.flashcards.map((card) =>
      [
        clean(card.front),
        clean(card.back),
        clean(
          `${studyData.courseId} ${card.category.toLowerCase().replace(/\s+/g, '-')} ${card.topicId}`,
        ),
      ].join('\t'),
    ),
  ];
  return `${rows.join('\n')}\n`;
}
