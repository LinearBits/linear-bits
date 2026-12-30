import { mergeAttributes, Node, type Extensions } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { isLessonLinkHref } from '@linearbits/shared/lessons/inlineMarkdown';
import {
  LessonCalloutView,
  LessonCodeView,
  LessonKeyPointsView,
  LessonProblemRefView,
  LessonStepsView,
  LessonTableView,
} from './LessonBlockViews';
import {
  LessonEmbedView,
  LessonImageView,
  LessonMediaView,
  LessonRawView,
} from './LessonMediaBlockViews';
import { LessonHighlight } from './tiptapLessonSchema';

/** Let interactive controls inside custom block views handle their own input without ProseMirror interference. */
function stopBlockViewEvent({ event }: { event: Event }): boolean {
  const target = event.target as HTMLElement | null;
  if (!target) return false;
  return !target.closest('[data-drag-handle]');
}

const lessonNodeView = (Component: Parameters<typeof ReactNodeViewRenderer>[0]) =>
  ReactNodeViewRenderer(Component, { stopEvent: stopBlockViewEvent });

const LessonCalloutNode = Node.create({
  name: 'lessonCallout',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      tone: { default: 'note' },
      title: { default: '' },
      textHtml: { default: '' },
    };
  },
  parseHTML: () => [{ tag: 'div[data-lesson-block="callout"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-lesson-block': 'callout' }),
  ],
  addNodeView: () => lessonNodeView(LessonCalloutView),
});

const LessonCodeNode = Node.create({
  name: 'lessonCode',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      lang: { default: '' },
      code: { default: '' },
      caption: { default: '' },
      id: { default: '' },
      run: { default: null },
    };
  },
  parseHTML: () => [{ tag: 'div[data-lesson-block="code"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-lesson-block': 'code' }),
  ],
  addNodeView: () => lessonNodeView(LessonCodeView),
});

const LessonStepsNode = Node.create({
  name: 'lessonSteps',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      steps: { default: [{ title: '', caption: '' }] },
    };
  },
  parseHTML: () => [{ tag: 'div[data-lesson-block="steps"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-lesson-block': 'steps' }),
  ],
  addNodeView: () => lessonNodeView(LessonStepsView),
});

const LessonKeyPointsNode = Node.create({
  name: 'lessonKeyPoints',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      points: { default: [''] },
    };
  },
  parseHTML: () => [{ tag: 'div[data-lesson-block="keyPoints"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-lesson-block': 'keyPoints' }),
  ],
  addNodeView: () => lessonNodeView(LessonKeyPointsView),
});

const LessonProblemRefNode = Node.create({
  name: 'lessonProblemRef',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      itemId: { default: '' },
      note: { default: '' },
    };
  },
  parseHTML: () => [{ tag: 'div[data-lesson-block="problemRef"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-lesson-block': 'problemRef' }),
  ],
  addNodeView: () => lessonNodeView(LessonProblemRefView),
});

const LessonImageNode = Node.create({
  name: 'lessonImage',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      url: { default: '' },
      caption: { default: '' },
      alt: { default: '' },
      withBorder: { default: false },
      withBackground: { default: false },
      stretched: { default: false },
      width: { default: null },
      height: { default: null },
    };
  },
  parseHTML: () => [{ tag: 'div[data-lesson-block="image"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-lesson-block': 'image' }),
  ],
  addNodeView: () => lessonNodeView(LessonImageView),
});

const LessonMediaNode = Node.create({
  name: 'lessonMedia',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      mediaType: { default: 'video' },
      src: { default: '' },
      caption: { default: '' },
    };
  },
  parseHTML: () => [{ tag: 'div[data-lesson-block="media"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-lesson-block': 'media' }),
  ],
  addNodeView: () => lessonNodeView(LessonMediaView),
});

const LessonTableNode = Node.create({
  name: 'lessonTable',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      withHeadings: { default: true },
      rows: {
        default: [
          ['Column 1', 'Column 2'],
          ['', ''],
        ],
      },
    };
  },
  parseHTML: () => [{ tag: 'div[data-lesson-block="table"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-lesson-block': 'table' }),
  ],
  addNodeView: () => lessonNodeView(LessonTableView),
});

const LessonEmbedNode = Node.create({
  name: 'lessonEmbed',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      provider: { default: 'youtube' },
      source: { default: '' },
      embedUrl: { default: '' },
      caption: { default: '' },
      width: { default: null },
      height: { default: null },
    };
  },
  parseHTML: () => [{ tag: 'div[data-lesson-block="embed"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-lesson-block': 'embed' }),
  ],
  addNodeView: () => lessonNodeView(LessonEmbedView),
});

const LessonRawNode = Node.create({
  name: 'lessonRaw',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      html: { default: '' },
    };
  },
  parseHTML: () => [{ tag: 'div[data-lesson-block="raw"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-lesson-block': 'raw' }),
  ],
  addNodeView: () => lessonNodeView(LessonRawView),
});

export function createLessonEditorExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      codeBlock: false,
      link: {
        openOnClick: false,
        autolink: false,
        isAllowedUri: (url) => isLessonLinkHref(url),
      },
    }),
    LessonHighlight,
    LessonCalloutNode,
    LessonCodeNode,
    LessonStepsNode,
    LessonKeyPointsNode,
    LessonProblemRefNode,
    LessonImageNode,
    LessonMediaNode,
    LessonTableNode,
    LessonEmbedNode,
    LessonRawNode,
  ];
}
