import Header from '@editorjs/header';
import List from '@editorjs/list';
import InlineCode from '@editorjs/inline-code';
import Quote from '@editorjs/quote';
import Checklist from '@editorjs/checklist';
import Delimiter from '@editorjs/delimiter';
import Marker from '@editorjs/marker';
import Table from '@editorjs/table';
import Embed from '@editorjs/embed';
import Raw from '@editorjs/raw';
import type { EditorConfig, ToolConstructable } from '@editorjs/editorjs';
import { CalloutTool } from './callout';
import { CodeTool } from './code';
import { LessonImageTool } from './image';
import { LessonMediaTool } from './media';
import { StepsTool } from './steps';
import { KeyPointsTool } from './keyPoints';
import { ProblemRefTool, type ProblemOption } from './problemRef';

export type { ProblemOption } from './problemRef';

const INLINE = ['bold', 'italic', 'link', 'inlineCode', 'marker'] as const;

const asTool = (cls: unknown) => cls as unknown as ToolConstructable;

/** Editor.js tool map. Block tools map to LessonBlock kinds via the adapter. */
export function buildLessonTools(
  problems: ProblemOption[],
  onSaveBlockedChange?: (tool: object, blocked: boolean) => void,
): NonNullable<EditorConfig['tools']> {
  return {
    paragraph: { inlineToolbar: [...INLINE] },
    inlineCode: { class: asTool(InlineCode) },
    marker: { class: Marker },
    header: {
      class: asTool(Header),
      config: { levels: [2, 3], defaultLevel: 2, placeholder: 'Heading' },
      inlineToolbar: false,
      shortcut: 'CMD+SHIFT+H',
    },
    list: {
      class: asTool(List),
      inlineToolbar: [...INLINE],
      shortcut: 'CMD+SHIFT+L',
    },
    checklist: {
      class: Checklist,
      inlineToolbar: [...INLINE],
      shortcut: 'CMD+SHIFT+C',
    },
    quote: {
      class: asTool(Quote),
      inlineToolbar: [...INLINE],
      config: {
        quotePlaceholder: 'Enter a quote',
        captionPlaceholder: 'Quote author / source',
      },
      shortcut: 'CMD+SHIFT+Q',
    },
    delimiter: { class: asTool(Delimiter) },
    image: {
      class: asTool(LessonImageTool),
      config: { onSaveBlockedChange },
      shortcut: 'CMD+SHIFT+I',
    },
    media: { class: asTool(LessonMediaTool), config: { onSaveBlockedChange } },
    table: {
      class: asTool(Table),
      inlineToolbar: [...INLINE],
      config: { rows: 2, cols: 3, withHeadings: true },
      shortcut: 'CMD+SHIFT+T',
    },
    embed: {
      class: Embed,
      config: {
        services: {
          youtube: true,
          vimeo: true,
          codepen: true,
          twitter: true,
          instagram: true,
          gfycat: true,
          imgur: true,
          'twitch-video': true,
          'twitch-channel': true,
        },
      },
    },
    raw: {
      class: Raw,
      config: {
        placeholder: 'Paste trusted HTML — scripts and handlers are stripped on save',
      },
    },
    callout: {
      class: asTool(CalloutTool),
      inlineToolbar: [...INLINE],
      shortcut: 'CMD+SHIFT+A',
    },
    code: { class: asTool(CodeTool), shortcut: 'CMD+SHIFT+E' },
    steps: { class: asTool(StepsTool), inlineToolbar: [...INLINE] },
    keyPoints: { class: asTool(KeyPointsTool), inlineToolbar: [...INLINE] },
    problemRef: { class: asTool(ProblemRefTool), config: { items: problems } },
  };
}
