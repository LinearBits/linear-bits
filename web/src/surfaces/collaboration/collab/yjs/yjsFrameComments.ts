/**
 * Yjs bindings for frame-anchored comment threads.
 *
 * Layout: doc.getMap(`frameComments:${pluginId}`) → commentId → FrameComment
 * Lives on the same room document as the canvas graph so Hocuspocus syncs it.
 *
 * Each plugin gets its own top-level map rather than a `Y.Map` nested under one
 * root: two peers that both wrote a plugin's first comment would each create
 * the nested map, and Y.Map keeps only one of them. Top-level types merge by
 * name, so they cannot race.
 */
import * as Y from 'yjs';
import type { FrameComment } from '../frameComments';
import { isFrameComment } from '../frameComments';

const YJS_FRAME_COMMENTS_KEY = 'frameComments' as const;

function normalizeKey(pluginId: string): string {
  return pluginId.trim().toLowerCase();
}

function pluginMap(doc: Y.Doc, key: string): Y.Map<FrameComment> {
  return doc.getMap<FrameComment>(`${YJS_FRAME_COMMENTS_KEY}:${key}`);
}

/** Read all frame comments for a plugin (sorted by createdAt). */
export function readFrameComments(doc: Y.Doc, pluginId: string): FrameComment[] {
  return [...pluginMap(doc, normalizeKey(pluginId)).values()]
    .filter(isFrameComment)
    .sort((a, b) => a.createdAt - b.createdAt);
}

/** Insert or replace a comment (idempotent by id). */
export function writeFrameComment(doc: Y.Doc, pluginId: string, comment: FrameComment): void {
  if (!isFrameComment(comment)) return;
  doc.transact(() => {
    pluginMap(doc, normalizeKey(pluginId)).set(comment.id, comment);
  });
}

/** Remove a comment by id. */
export function deleteFrameComment(doc: Y.Doc, pluginId: string, commentId: string): void {
  const map = pluginMap(doc, normalizeKey(pluginId));
  if (!map.has(commentId)) return;
  doc.transact(() => map.delete(commentId));
}

/**
 * Observe comments for a plugin. Calls `onChange` immediately with the current
 * list, then on every change to that plugin's map.
 */
export function observeFrameComments(
  doc: Y.Doc,
  pluginId: string,
  onChange: (comments: FrameComment[]) => void,
): () => void {
  const key = normalizeKey(pluginId);
  const map = pluginMap(doc, key);
  const onPlugin = () => onChange(readFrameComments(doc, key));
  map.observe(onPlugin);
  onPlugin();
  return () => map.unobserve(onPlugin);
}
