import type { LessonCodeRun } from '../lessonBlocks';
import { h, ICONS, labeled, toStr, type ToolCtor } from './dom';

/** `id`/`run` are authored elsewhere; the tool never edits them, only carries them. */
type CodeData = {
  lang: string;
  code: string;
  caption: string;
  id?: string;
  run?: LessonCodeRun;
};

const COMMON_LANGS = [
  'ts',
  'tsx',
  'js',
  'jsx',
  'python',
  'java',
  'go',
  'rust',
  'cpp',
  'c',
  'csharp',
  'sql',
  'bash',
  'json',
  'text',
];

/** Editor.js block tool for a lesson `code` block (language + code + caption). */
export class CodeTool {
  private data: CodeData;
  private wrapper: HTMLDivElement;
  private langInput: HTMLInputElement | null = null;
  private codeArea: HTMLTextAreaElement | null = null;
  private captionInput: HTMLInputElement | null = null;

  static get toolbox() {
    return { title: 'Code', icon: ICONS.code };
  }

  static get sanitize() {
    // Every key needs an entry or Editor.js drops it from the saved block data.
    // The value must be `true`, not `false`: in editor.js 2.31 a rule of `false`
    // means "clean this string with an empty tag allow-list", which strips
    // anything angle-bracketed — so `vector<int>` in a code body or in a
    // `run.challenge` would come back as `vector`. `true` returns the value
    // untouched, which is what source code and its runnable challenge need.
    // `caption` is a plain <input> too, and the adapter reads it as text.
    // Nothing here is an XSS vector: the learner renders these as text children,
    // which React escapes.
    return { lang: true, code: true, caption: true, id: true, run: true };
  }

  static get enableLineBreaks() {
    return true;
  }

  constructor({ data }: ToolCtor<CodeData>) {
    this.data = {
      lang: toStr(data?.lang),
      code: toStr(data?.code),
      caption: toStr(data?.caption),
      ...(data?.id ? { id: toStr(data.id) } : {}),
      ...(data?.run ? { run: data.run } : {}),
    };
    this.wrapper = h('div', 'le-block');
  }

  render(): HTMLDivElement {
    this.wrapper.append(h('div', 'le-block__title', { textContent: 'Code' }));

    // `id`/`run` are invisible otherwise, so deleting or duplicating this block
    // silently drops (or clones the id of) a runnable challenge.
    if (this.data.run || this.data.id) {
      const label = this.data.run ? 'Runnable challenge' : 'Tracked block';
      this.wrapper.append(
        h('div', 'le-note', {
          textContent: this.data.id ? `${label} · id: ${this.data.id}` : label,
        }),
      );
    }

    const langInput = h('input', 'le-input le-input--sm', {
      value: this.data.lang,
      placeholder: 'language (e.g. python)',
    });
    const listId = `le-langs-${Math.random().toString(36).slice(2, 8)}`;
    const langs = h('datalist', undefined, { id: listId });
    for (const lang of COMMON_LANGS) langs.append(h('option', undefined, { value: lang }));
    langInput.setAttribute('list', listId);
    this.langInput = langInput;

    const codeArea = h('textarea', 'le-textarea', {
      value: this.data.code,
      placeholder: 'Paste or type code…',
      spellcheck: false,
      rows: Math.min(Math.max(this.data.code.split('\n').length, 3), 20),
    });
    this.codeArea = codeArea;

    const captionInput = h('input', 'le-input', {
      value: this.data.caption,
      placeholder: 'Caption (optional)',
    });
    this.captionInput = captionInput;

    this.wrapper.append(labeled('Language', langInput), langs, codeArea, captionInput);
    return this.wrapper;
  }

  save(): CodeData {
    return {
      lang: this.langInput?.value.trim() ?? '',
      code: this.codeArea?.value ?? '',
      caption: this.captionInput?.value.trim() ?? '',
      ...(this.data.id ? { id: this.data.id } : {}),
      ...(this.data.run ? { run: this.data.run } : {}),
    };
  }
}
