import { editable, h, ICONS, iconButton, toStr, type ToolCtor } from './dom';

type KeyPointsData = { points: string[] };

/** Editor.js block tool for a lesson `keyPoints` block (a bulleted takeaways box). */
export class KeyPointsTool {
  private points: string[];
  private wrapper: HTMLDivElement;
  private list: HTMLDivElement | null = null;

  static get toolbox() {
    return { title: 'Key points', icon: ICONS.keyPoints };
  }

  static get sanitize() {
    return {
      points: {
        b: true,
        i: true,
        a: { href: true },
        code: true,
        mark: { class: 'cdx-marker' },
        br: true,
      },
    };
  }

  constructor({ data }: ToolCtor<KeyPointsData>) {
    const raw = Array.isArray(data?.points) ? data.points : [];
    this.points = raw.map(toStr);
    if (!this.points.length) this.points = [''];
    this.wrapper = h('div', 'le-block');
  }

  render(): HTMLDivElement {
    this.wrapper.append(h('div', 'le-block__title', { textContent: 'Key points' }));

    const list = h('div', 'le-rows');
    this.list = list;
    for (const point of this.points) list.append(this.row(point));

    const add = iconButton('Add point', `${ICONS.plus}<span>Add point</span>`, 'le-addbtn');
    add.addEventListener('click', () => list.append(this.row('')));

    this.wrapper.append(list, add);
    return this.wrapper;
  }

  private row(point: string): HTMLDivElement {
    const row = h('div', 'le-row');
    row.dataset.role = 'point';

    const field = editable(point, 'Key takeaway…');
    field.dataset.role = 'text';

    const remove = iconButton('Remove point', ICONS.trash);
    remove.addEventListener('click', () => row.remove());

    row.append(field, remove);
    return row;
  }

  save(): KeyPointsData {
    const rows = Array.from(this.list?.querySelectorAll('[data-role="point"]') ?? []);
    const points = rows.map(
      (row) => (row.querySelector('[data-role="text"]') as HTMLElement | null)?.innerHTML ?? '',
    );
    return { points };
  }
}
