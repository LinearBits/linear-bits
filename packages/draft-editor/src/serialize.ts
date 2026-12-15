import './globalShim';
import { ContentState, convertFromRaw, convertToRaw, EditorState } from 'draft-js';

export function draftRawFromPlain(text: string): string {
  const state = EditorState.createWithContent(ContentState.createFromText(text));
  return JSON.stringify(convertToRaw(state.getCurrentContent()));
}

export function plainTextFromDraftRaw(rawJson: string): string {
  if (!rawJson.trim()) return '';
  try {
    return convertFromRaw(JSON.parse(rawJson) as ReturnType<typeof convertToRaw>).getPlainText(
      '\n',
    );
  } catch {
    return '';
  }
}
