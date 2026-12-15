import { h, ICONS, labeled, toStr, type ToolCtor } from './dom';

type ProblemRefData = { itemId: string; note: string };

export type ProblemOption = { id: string; title: string };

function readItems(config: unknown): ProblemOption[] {
  if (!config || typeof config !== 'object') return [];
  const items = (config as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];
  return items.filter(
    (it): it is ProblemOption =>
      !!it && typeof it === 'object' && typeof (it as ProblemOption).id === 'string',
  );
}

/** Editor.js block tool for a lesson `problemRef` — a deep link to a catalog item. */
export class ProblemRefTool {
  private data: ProblemRefData;
  private items: ProblemOption[];
  private wrapper: HTMLDivElement;
  private idInput: HTMLInputElement | null = null;
  private noteInput: HTMLInputElement | null = null;

  static get toolbox() {
    return { title: 'Problem link', icon: ICONS.problemRef };
  }

  static get sanitize() {
    // `note` is a plain <input>; see CalloutTool.sanitize.
    return { itemId: false, note: true };
  }

  constructor({ data, config }: ToolCtor<ProblemRefData>) {
    this.data = { itemId: toStr(data?.itemId), note: toStr(data?.note) };
    this.items = readItems(config);
    this.wrapper = h('div', 'le-block');
  }

  render(): HTMLDivElement {
    this.wrapper.append(h('div', 'le-block__title', { textContent: 'Problem link' }));

    const idInput = h('input', 'le-input', {
      value: this.data.itemId,
      placeholder: 'item id (e.g. two-sum)',
    });
    if (this.items.length) {
      const listId = `le-items-${Math.random().toString(36).slice(2, 8)}`;
      const datalist = h('datalist', undefined, { id: listId });
      for (const item of this.items) {
        datalist.append(h('option', undefined, { value: item.id, label: item.title }));
      }
      idInput.setAttribute('list', listId);
      this.wrapper.append(datalist);
    }
    this.idInput = idInput;

    const noteInput = h('input', 'le-input', {
      value: this.data.note,
      placeholder: 'Note shown under the link (optional)',
    });
    this.noteInput = noteInput;

    this.wrapper.append(labeled('Item id', idInput), labeled('Note', noteInput));
    return this.wrapper;
  }

  save(): ProblemRefData {
    return {
      itemId: this.idInput?.value.trim() ?? '',
      note: this.noteInput?.value.trim() ?? '',
    };
  }
}
