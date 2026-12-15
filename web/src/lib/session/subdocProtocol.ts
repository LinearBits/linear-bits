import { isRecord } from '@/lib/utils/isRecord';
import {
  SYSTEM_NODE_NOTE_TAG_IDS,
  SYSTEM_NODE_STATUS_IDS,
  SYSTEM_NODE_TIER_IDS,
  SYSTEM_PRIMITIVE_TYPES,
  type SystemDesignElement,
} from './systemDesignElement';
/**
 * Sub-document collaboration payloads for whiteboard scenes, shared code
 * editors, and shared notes keyed by panel node id.
 */
export const SUBDOC_TAG = '__subdoc' as const;

export type SubDocKind = 'whiteboard' | 'collab-code' | 'notes';

export interface WhiteboardPayload {
  elements: WhiteboardElement[];
  appState?: Record<string, unknown>;
  files?: Record<string, unknown>;
  strokes?: string[];
  sysElements?: SystemDesignElement[];
}

export interface WhiteboardElement {
  id: string;
  isDeleted?: boolean;
  version?: number;
  versionNonce?: number;
  [key: string]: unknown;
}

export interface EditorPayload {
  text: string;
  language: string;
  locked?: boolean;
}

export interface NotesPayload {
  text: string;
}

export type SubDocPayload = WhiteboardPayload | EditorPayload | NotesPayload;

export interface SubDocSnapshot {
  nodeId: string;
  kind: SubDocKind;
  rev: number;
  payload: SubDocPayload;
}

interface SubDocSnapshotOp {
  [SUBDOC_TAG]: 'snapshot';
  doc: SubDocSnapshot;
}

export interface SubDocWhiteboardPatchOp {
  [SUBDOC_TAG]: 'patch-whiteboard';
  nodeId: string;
  elements: WhiteboardElement[];
  removedIds?: string[];
  rev: number;
}

interface SubDocEditorPatchOp {
  [SUBDOC_TAG]: 'patch-editor';
  nodeId: string;
  text: string;
  language: string;
  rev: number;
}

interface SubDocNotesPatchOp {
  [SUBDOC_TAG]: 'patch-notes';
  nodeId: string;
  text: string;
  rev: number;
}

export interface SubDocCursorOp {
  [SUBDOC_TAG]: 'cursor';
  nodeId: string;
  kind: SubDocKind;
  x: number;
  y: number;
  line?: number;
  col?: number;
}

export type SubDocOp =
  | SubDocSnapshotOp
  | SubDocWhiteboardPatchOp
  | SubDocEditorPatchOp
  | SubDocNotesPatchOp
  | SubDocCursorOp;

/**
 * Size ceilings for a peer op. A guest can broadcast any JSON the relay
 * forwards, and every peer applies it straight into its sub-doc, so a
 * 500k-element patch or a 40 MB notes text would freeze the whole room.
 */
export const MAX_SUBDOC_TEXT_CHARS = 1_000_000;
export const MAX_SUBDOC_ELEMENTS = 20_000;
export const MAX_SUBDOC_FILES = 200;

function isStr(v: unknown): v is string {
  return typeof v === 'string';
}
function isText(v: unknown): v is string {
  return isStr(v) && v.length <= MAX_SUBDOC_TEXT_CHARS;
}
function isBoundedArray(v: unknown): v is unknown[] {
  return Array.isArray(v) && v.length <= MAX_SUBDOC_ELEMENTS;
}
function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}
function isSubDocKind(v: unknown): v is SubDocKind {
  return v === 'whiteboard' || v === 'collab-code' || v === 'notes';
}
function isWhiteboardElement(v: unknown): v is WhiteboardElement {
  return isRecord(v) && isStr(v.id);
}
function isWhiteboardElements(v: unknown): v is WhiteboardElement[] {
  return isBoundedArray(v) && v.every(isWhiteboardElement);
}
function isStrArray(v: unknown): v is string[] {
  return isBoundedArray(v) && v.every(isStr);
}

const VALID_SYS_TYPES = new Set<string>(SYSTEM_PRIMITIVE_TYPES);
const VALID_SYS_TAGS = new Set<string>(SYSTEM_NODE_NOTE_TAG_IDS);
const VALID_SYS_STATUSES = new Set<string>(SYSTEM_NODE_STATUS_IDS);
const VALID_SYS_TIERS = new Set<string>(SYSTEM_NODE_TIER_IDS);
const MAX_SYS_COORD = 1e6;
const MAX_SYS_COMMENTS = 200;

function isBoundedCoord(v: unknown): v is number {
  return isFiniteNum(v) && Math.abs(v) <= MAX_SYS_COORD;
}
function isBoundedDim(v: unknown): v is number {
  return isFiniteNum(v) && v > 0 && v <= MAX_SYS_COORD;
}
function isOptStr(v: unknown, maxLen = 4_000): boolean {
  return v === undefined || (isStr(v) && v.length <= maxLen);
}
function isSysComment(v: unknown): boolean {
  return (
    isRecord(v) &&
    isStr(v.id) &&
    v.id.length <= 128 &&
    isOptStr(v.authorId, 128) &&
    isStr(v.authorName) &&
    v.authorName.length <= 256 &&
    isOptStr(v.author, 256) &&
    isOptStr(v.authorColor, 64) &&
    isStr(v.text) &&
    v.text.length <= 10_000 &&
    (v.tag === undefined || (isStr(v.tag) && VALID_SYS_TAGS.has(v.tag))) &&
    isFiniteNum(v.createdAt) &&
    (v.resolved === undefined || typeof v.resolved === 'boolean')
  );
}
function isSysElement(v: unknown): v is SystemDesignElement {
  return (
    isRecord(v) &&
    isStr(v.id) &&
    v.id.length > 0 &&
    v.id.length <= 128 &&
    isStr(v.type) &&
    VALID_SYS_TYPES.has(v.type) &&
    isBoundedCoord(v.x) &&
    isBoundedCoord(v.y) &&
    isBoundedDim(v.width) &&
    isBoundedDim(v.height) &&
    isStr(v.label) &&
    v.label.length <= 512 &&
    isOptStr(v.subLabel, 512) &&
    isOptStr(v.qps, 128) &&
    isOptStr(v.latency, 128) &&
    (v.replicas === undefined ||
      (isFiniteNum(v.replicas) && v.replicas >= 1 && v.replicas <= 999)) &&
    isOptStr(v.protocol, 64) &&
    (v.status === undefined || (isStr(v.status) && VALID_SYS_STATUSES.has(v.status))) &&
    (v.tier === undefined || (isStr(v.tier) && VALID_SYS_TIERS.has(v.tier))) &&
    (v.locked === undefined || typeof v.locked === 'boolean') &&
    isOptStr(v.note, 20_000) &&
    (v.noteTag === undefined || (isStr(v.noteTag) && VALID_SYS_TAGS.has(v.noteTag))) &&
    (v.comments === undefined ||
      (Array.isArray(v.comments) &&
        v.comments.length <= MAX_SYS_COMMENTS &&
        v.comments.every(isSysComment)))
  );
}
function isSysElements(v: unknown): v is SystemDesignElement[] {
  return isBoundedArray(v) && v.every(isSysElement);
}

/** The payload must match its kind: consumers read it without re-checking. */
function isSubDocPayload(kind: SubDocKind, v: unknown): v is SubDocPayload {
  if (!isRecord(v)) return false;
  switch (kind) {
    case 'whiteboard':
      return (
        isWhiteboardElements(v.elements) &&
        (v.appState === undefined || isRecord(v.appState)) &&
        (v.files === undefined ||
          (isRecord(v.files) && Object.keys(v.files).length <= MAX_SUBDOC_FILES)) &&
        (v.strokes === undefined || isStrArray(v.strokes)) &&
        (v.sysElements === undefined || isSysElements(v.sysElements))
      );
    case 'collab-code':
      return (
        isText(v.text) &&
        isStr(v.language) &&
        (v.locked === undefined || typeof v.locked === 'boolean')
      );
    case 'notes':
      return isText(v.text);
  }
}

/**
 * Full structural guard for a remote peer op. Validates every field a consumer
 * reads (text / language / rev / nodeId / elements / coordinates), not just the
 * discriminator tag — an unvalidated peer payload is applied straight into the
 * shared sub-doc, so a non-string `text` or `NaN` `rev` would corrupt it for all.
 */
export function isSubDocOp(value: unknown): value is SubDocOp {
  if (value === null || typeof value !== 'object') return false;
  const op = value as Record<string, unknown>;
  switch (op[SUBDOC_TAG]) {
    case 'snapshot': {
      const d = op.doc;
      if (!isRecord(d)) return false;
      return (
        isStr(d.nodeId) &&
        isSubDocKind(d.kind) &&
        isFiniteNum(d.rev) &&
        isSubDocPayload(d.kind, d.payload)
      );
    }
    case 'patch-whiteboard':
      return (
        isStr(op.nodeId) &&
        isWhiteboardElements(op.elements) &&
        isFiniteNum(op.rev) &&
        (op.removedIds === undefined || isStrArray(op.removedIds))
      );
    case 'patch-editor':
      return isStr(op.nodeId) && isText(op.text) && isStr(op.language) && isFiniteNum(op.rev);
    case 'patch-notes':
      return isStr(op.nodeId) && isText(op.text) && isFiniteNum(op.rev);
    case 'cursor':
      return isStr(op.nodeId) && isSubDocKind(op.kind) && isFiniteNum(op.x) && isFiniteNum(op.y);
    default:
      return false;
  }
}

export function isSubDocEditOp(op: SubDocOp): op is Exclude<SubDocOp, SubDocCursorOp> {
  return op[SUBDOC_TAG] !== 'cursor';
}

function normalizeLanguage(language: string): string {
  return language.trim() || 'javascript';
}

function normalizeRev(rev: number): number {
  return Number.isFinite(rev) ? Math.max(0, Math.round(rev)) : 0;
}

export function emptyWhiteboardPayload(): WhiteboardPayload {
  return { elements: [], appState: {}, files: {}, strokes: [], sysElements: [] };
}

export function emptyEditorPayload(language = 'javascript'): EditorPayload {
  return { text: '', language: normalizeLanguage(language) };
}

export function emptyNotesPayload(): NotesPayload {
  return { text: '' };
}

export function subDocSignature(docs: Readonly<Record<string, SubDocSnapshot>>): string {
  return Object.entries(docs)
    .filter(([id]) => id.trim().length > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, d]) => `${id.trim()}:${d.kind}:${normalizeRev(d.rev)}`)
    .join('|');
}
