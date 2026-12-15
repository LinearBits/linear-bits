import './globalShim';
import React, { useEffect, useState } from 'react';
import createStaticToolbarPlugin from '@draft-js-plugins/static-toolbar';
import createInlineToolbarPlugin from '@draft-js-plugins/inline-toolbar';
import createEmojiPlugin from '@draft-js-plugins/emoji';
import createAlignmentPlugin from '@draft-js-plugins/alignment';
import createFocusPlugin from '@draft-js-plugins/focus';
import createResizeablePlugin from '@draft-js-plugins/resizeable';
import createBlockDndPlugin from '@draft-js-plugins/drag-n-drop';
import createHashtagPlugin from '@draft-js-plugins/hashtag';
import createLinkifyPlugin from '@draft-js-plugins/linkify';
import createUndoPlugin from '@draft-js-plugins/undo';
import createVideoPlugin from '@draft-js-plugins/video';
import createDividerPlugin from '@draft-js-plugins/divider';
import createImagePlugin from '@draft-js-plugins/image';
import type { EditorPlugin } from '@draft-js-plugins/editor';

import type { CoreDraftPlugin } from './types';
import { staticToolbarTheme, inlineToolbarTheme, emojiTheme, alignmentTheme } from './theme';
import { FormatButtons, findLinkEntities, LinkSpan, makeImageButton } from './ToolbarButtons';

/* ═══════════════════════════════════════════════════════════════════
   plugins.ts — Typed, fully-wired Draft.js core plugins.

   Each entry returns a DraftPluginInstance whose UI declares an explicit
   `slot` + `order`, so the toolbar is deterministic (no more
   Object.entries iteration order) and decorators compose in the single
   order @draft-js-plugins supports:
       resizeable → alignment → focus → drag-n-drop
   (encoded via the contribution `order` field, 1..4).
   ═══════════════════════════════════════════════════════════════════ */

export const coreDraftPlugins: CoreDraftPlugin[] = [
  /* ── Decorator-bearing plugins (order 1..4 = composition order) ──── */
  {
    id: 'resizeable',
    order: 1,
    create: () => {
      const p = createResizeablePlugin();
      return { plugin: p, decorator: p.decorator };
    },
  },
  {
    id: 'alignment',
    order: 2,
    create: () => {
      const p = createAlignmentPlugin({ theme: alignmentTheme });
      return {
        plugin: p,
        decorator: p.decorator,
        ui: [
          {
            id: 'alignment-tool',
            slot: 'overlay',
            order: 20,
            render: () => React.createElement(p.AlignmentTool),
          },
        ],
      };
    },
  },
  {
    id: 'focus',
    order: 3,
    create: () => {
      const p = createFocusPlugin();
      return { plugin: p, decorator: p.decorator };
    },
  },
  {
    id: 'drag-n-drop',
    order: 4,
    create: () => {
      // Block-level drag-and-drop reordering. The previous build passed a
      // no-op `{ handleUpload, addImage }` config this plugin does not
      // accept; it takes none. Image *upload* is handled by the image
      // toolbar button instead.
      const p = createBlockDndPlugin();
      return { plugin: p, decorator: p.decorator };
    },
  },

  /* ── Static toolbar (now actually has formatting buttons) ────────── */
  {
    id: 'static-toolbar',
    order: 10,
    create: () => {
      const p = createStaticToolbarPlugin({ theme: staticToolbarTheme });
      const Toolbar = p.Toolbar;
      const StaticToolbarUI: React.FC = () =>
        React.createElement(Toolbar, {
          children: (externalProps: never) => React.createElement(FormatButtons, externalProps),
        } as never);
      return {
        plugin: p,
        ui: [{ id: 'static-toolbar', slot: 'toolbar', order: 10, render: StaticToolbarUI }],
      };
    },
  },

  /* ── Inline (floating) toolbar — also gets formatting buttons ────── */
  {
    id: 'inline-toolbar',
    order: 11,
    create: () => {
      const p = createInlineToolbarPlugin({ theme: inlineToolbarTheme });
      const InlineToolbar = p.InlineToolbar;

      // The plugin store is wired during the host Editor's mount. Guard the
      // very first render so the floating toolbar never reads an
      // uninitialised store (the source of the old crash this replaces).
      const SafeInlineToolbarUI: React.FC = () => {
        const [ready, setReady] = useState(false);
        useEffect(() => setReady(true), []);
        if (!ready) return null;
        return React.createElement(InlineToolbar, {
          children: (externalProps: never) => React.createElement(FormatButtons, externalProps),
        } as never);
      };

      return {
        plugin: p,
        ui: [{ id: 'inline-toolbar', slot: 'overlay', order: 10, render: SafeInlineToolbarUI }],
      };
    },
  },

  /* ── Emoji ───────────────────────────────────────────────────────── */
  {
    id: 'emoji',
    order: 12,
    create: () => {
      const p = createEmojiPlugin({ theme: emojiTheme, useNativeArt: true });
      return {
        plugin: p,
        ui: [
          {
            id: 'emoji-select',
            slot: 'toolbar',
            order: 30,
            render: () => React.createElement(p.EmojiSelect),
          },
          {
            id: 'emoji-suggestions',
            slot: 'overlay',
            order: 30,
            render: () => React.createElement(p.EmojiSuggestions),
          },
        ],
      };
    },
  },

  /* ── Hashtag (#tags) ─────────────────────────────────────────────── */
  {
    id: 'hashtag',
    order: 13,
    create: () => ({ plugin: createHashtagPlugin() }),
  },

  /* ── Linkify (auto-detect URLs) — opens safely in a new tab ──────── */
  {
    id: 'linkify',
    order: 14,
    create: () => ({
      plugin: createLinkifyPlugin({ target: '_blank', rel: 'noopener noreferrer' }),
    }),
  },

  /* ── Manual LINK entities: clickable-anchor decorator ────────────── */
  {
    id: 'link',
    order: 15,
    create: () => {
      const plugin: EditorPlugin = {
        decorators: [{ strategy: findLinkEntities, component: LinkSpan as never }],
      };
      return { plugin };
    },
  },

  /* ── Undo / Redo ─────────────────────────────────────────────────── */
  {
    id: 'undo',
    order: 17,
    create: () => {
      // Theme the undo/redo buttons to match the rest of the toolbar
      // (the default theme renders large white pills).
      const p = createUndoPlugin({ theme: { undo: 'dfx-btn', redo: 'dfx-btn' } });
      return {
        plugin: p,
        ui: [
          // Undo/Redo read editor state from the plugin's own store (wired
          // on the host Editor's mount), so they take no props.
          {
            id: 'undo',
            slot: 'toolbar',
            order: 20,
            render: () => React.createElement(p.UndoButton),
          },
          {
            id: 'redo',
            slot: 'toolbar',
            order: 21,
            render: () => React.createElement(p.RedoButton),
          },
        ],
      };
    },
  },

  /* ── Plugins that need the composed block decorator (order 20+) ──── */
  {
    id: 'video',
    order: 20,
    createWithDecorator: (decorator) => ({
      plugin: createVideoPlugin({ decorator: decorator as never }),
    }),
  },
  {
    id: 'divider',
    order: 21,
    createWithDecorator: (decorator) => {
      const p = createDividerPlugin({ decorator: decorator as never });
      return {
        plugin: p,
        ui: [
          {
            id: 'divider',
            slot: 'toolbar',
            order: 50,
            render: ({ getEditorState, setEditorState }) =>
              // `blockType` is used only to highlight the active state.
              React.createElement(p.DividerButton, {
                getEditorState,
                setEditorState,
                blockType: 'atomic',
              }),
          },
        ],
      };
    },
  },
  {
    id: 'image',
    order: 22,
    createWithDecorator: (decorator) => {
      const p = createImagePlugin({ decorator: decorator as never });
      const ImageButton = makeImageButton(p.addImage);
      return {
        plugin: p,
        ui: [{ id: 'image-insert', slot: 'toolbar', order: 40, render: ImageButton }],
      };
    },
  },
];

/**
 * The inline card editor's plugins: auto-links and clickable LINK entities
 * only. Everything heavier (toolbars, emoji, media) stays with the
 * full editor so a sticky note stays light.
 */
export const compactDraftPlugins: CoreDraftPlugin[] = coreDraftPlugins.filter(
  (plugin) => plugin.id === 'linkify' || plugin.id === 'link',
);
