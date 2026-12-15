import { editable, h, ICONS, iconButton, toStr, type ToolCtor } from './dom';

type Step = { title: string; caption: string };
type StepsData = { steps: Step[] };

/** Editor.js block tool for a lesson `steps` block (ordered how-to rows). */
export class StepsTool {
  private steps: Step[];
  private wrapper: HTMLDivElement;
  private list: HTMLDivElement | null = null;

  static get toolbox() {
    return { title: 'Steps', icon: ICONS.steps };
  }

  static get sanitize() {
    // `mark` is spelled out rather than inherited: Editor.js merges the inline
    // tools' own rules into the TOP level of this object only, so the nested
    // `caption` rule never receives Marker's and highlights were unwrapped.
    return {
      steps: {
        // A plain <input>; see CalloutTool.sanitize.
        title: true,
        caption: {
          b: true,
          i: true,
          a: { href: true },
          code: true,
          br: true,
          mark: { class: 'cdx-marker' },
        },
      },
    };
  }

  constructor({ data }: ToolCtor<StepsData>) {
    const raw = Array.isArray(data?.steps) ? data.steps : [];
    this.steps = raw.map((s) => ({ title: toStr(s?.title), caption: toStr(s?.caption) }));
    if (!this.steps.length) this.steps = [{ title: '', caption: '' }];
    this.wrapper = h('div', 'le-block');
  }

  render(): HTMLDivElement {
    this.wrapper.append(h('div', 'le-block__title', { textContent: 'Steps' }));

    const list = h('div', 'le-rows');
    this.list = list;
    for (const step of this.steps) list.append(this.row(step));

    const add = iconButton('Add step', `${ICONS.plus}<span>Add step</span>`, 'le-addbtn');
    add.addEventListener('click', () => list.append(this.row({ title: '', caption: '' })));

    this.wrapper.append(list, add);
    return this.wrapper;
  }

  private row(step: Step): HTMLDivElement {
    const row = h('div', 'le-row');
    row.dataset.role = 'step';

    const title = h('input', 'le-input le-input--sm', {
      value: step.title,
      placeholder: 'Title (optional)',
    });
    title.dataset.role = 'title';

    const caption = editable(step.caption, 'Describe this step…');
    caption.dataset.role = 'caption';

    const remove = iconButton('Remove step', ICONS.trash);
    remove.addEventListener('click', () => row.remove());

    row.append(title, caption, remove);
    return row;
  }

  save(): StepsData {
    const rows = Array.from(this.list?.querySelectorAll('[data-role="step"]') ?? []);
    const steps = rows.map((row) => ({
      title: (row.querySelector('[data-role="title"]') as HTMLInputElement | null)?.value ?? '',
      caption: (row.querySelector('[data-role="caption"]') as HTMLElement | null)?.innerHTML ?? '',
    }));
    return { steps };
  }
}
