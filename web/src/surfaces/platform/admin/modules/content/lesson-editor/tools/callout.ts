import {
  CALLOUT_TONES,
  CALLOUT_TONE_LABEL,
  isCalloutTone,
  type CalloutTone,
} from '../lessonBlocks';
import { editable, h, ICONS, labeled, toStr, type ToolCtor } from './dom';

type CalloutData = { tone: CalloutTone; title: string; text: string };

/** Editor.js block tool for a lesson `callout` (note / remember / warning). */
export class CalloutTool {
  private data: CalloutData;
  private wrapper: HTMLDivElement;
  private toneSelect: HTMLSelectElement | null = null;
  private titleInput: HTMLInputElement | null = null;
  private textField: HTMLDivElement | null = null;

  static get toolbox() {
    return { title: 'Callout', icon: ICONS.callout };
  }

  static get sanitize() {
    return {
      tone: false,
      // A plain <input>: `{}` would parse `Map<K, V>` as a tag and drop it.
      title: true,
      text: {
        b: true,
        i: true,
        a: { href: true },
        code: true,
        mark: { class: 'cdx-marker' },
        br: true,
      },
    };
  }

  constructor({ data }: ToolCtor<CalloutData>) {
    this.data = {
      tone: isCalloutTone(data?.tone) ? data.tone : 'note',
      title: toStr(data?.title),
      text: toStr(data?.text),
    };
    this.wrapper = h('div', 'le-callout');
  }

  render(): HTMLDivElement {
    this.wrapper.dataset.tone = this.data.tone;

    const bar = h('div', 'le-bar');
    const toneSelect = h('select', 'le-select');
    for (const tone of CALLOUT_TONES) {
      toneSelect.append(
        h('option', undefined, { value: tone, textContent: CALLOUT_TONE_LABEL[tone] }),
      );
    }
    toneSelect.value = this.data.tone;
    toneSelect.addEventListener('change', () => {
      this.wrapper.dataset.tone = toneSelect.value;
    });
    this.toneSelect = toneSelect;

    const titleInput = h('input', 'le-input', {
      value: this.data.title,
      placeholder: 'Title (optional)',
    });
    this.titleInput = titleInput;

    bar.append(labeled('Tone', toneSelect), titleInput);

    const textField = editable(this.data.text, 'Callout text…');
    this.textField = textField;

    this.wrapper.append(bar, textField);
    return this.wrapper;
  }

  save(): CalloutData {
    const tone = this.toneSelect?.value;
    return {
      tone: isCalloutTone(tone) ? tone : 'note',
      title: this.titleInput?.value.trim() ?? '',
      text: this.textField?.innerHTML ?? '',
    };
  }
}
