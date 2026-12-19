import * as Y from 'yjs';

export const YJS_SUBDOC_KEY = 'subdocs' as const;

export function bindSubdocRoot(doc: Y.Doc): Y.Map<Y.Map<unknown>> {
  return doc.getMap<Y.Map<unknown>>(YJS_SUBDOC_KEY);
}

export const CONTENT_TYPES = {
  text: Y.Text,
  elements: Y.Map,
  strokes: Y.Array,
  sysElements: Y.Map,
  sysElementOrder: Y.Array,
} as const;

export type ContentField = keyof typeof CONTENT_TYPES;
export type ContentType<F extends ContentField> = InstanceType<(typeof CONTENT_TYPES)[F]>;
export const CONTENT_FIELDS = Object.keys(CONTENT_TYPES) as ContentField[];

export const contentName = (nodeId: string, field: ContentField) => `subdoc:${nodeId}:${field}`;

/**
 * A panel's shared text, element map or stroke list stored as a top-level Yjs
 * type so concurrent first writes merge instead of overwriting each other.
 */
export function panelContent<F extends ContentField>(
  doc: Y.Doc,
  panel: Y.Map<unknown>,
  nodeId: string,
  field: F,
  create = true,
): ContentType<F> | undefined {
  const Type = CONTENT_TYPES[field];
  const nested = panel.get(field);
  if (nested instanceof Type) return nested as ContentType<F>;
  const name = contentName(nodeId, field);
  if (!create && !doc.share.has(name)) return undefined;
  return doc.get(name, Type) as ContentType<F>;
}

/** Remove a panel and empty its top-level content (top-level types cannot be deleted). */
export function deletePanel(doc: Y.Doc, root: Y.Map<Y.Map<unknown>>, nodeId: string): void {
  root.delete(nodeId);
  for (const field of CONTENT_FIELDS) {
    const name = contentName(nodeId, field);
    if (!doc.share.has(name)) continue;
    const type = doc.get(name, CONTENT_TYPES[field]);
    if (type instanceof Y.Map) for (const key of [...type.keys()]) type.delete(key);
    else if (type.length > 0) type.delete(0, type.length);
  }
}
