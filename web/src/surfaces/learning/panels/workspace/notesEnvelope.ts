export type NotesEngine = 'text' | 'draft' | 'block';

const MARK = '\u0000lb-notes:';

export function parseNotesEnvelope(text: string): { engine: NotesEngine; body: string } {
  if (!text.startsWith(MARK)) return { engine: 'text', body: text };
  const newline = text.indexOf('\n');
  if (newline < 0) return { engine: 'text', body: text };
  const engine = text.slice(MARK.length, newline);
  if (engine !== 'draft' && engine !== 'block') return { engine: 'text', body: text };
  return { engine, body: text.slice(newline + 1) };
}

export function writeNotesEnvelope(engine: NotesEngine, body: string): string {
  if (engine === 'text') return body;
  return `${MARK}${engine}\n${body}`;
}
