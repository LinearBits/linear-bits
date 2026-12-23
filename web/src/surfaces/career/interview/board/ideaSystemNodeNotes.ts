import {
  SYSTEM_NODE_NOTE_TAG_IDS,
  type SystemDesignElement,
  type SystemNodeComment,
  type SystemNodeNoteTag,
} from '@/lib/session/systemDesignElement';

interface SystemNodeNoteTagConfig {
  id: SystemNodeNoteTag;
  label: string;
  shortLabel: string;
  color: string;
  bg: string;
  border: string;
  bgColor: string;
}

export const SYSTEM_NODE_NOTE_TAGS: readonly SystemNodeNoteTagConfig[] = [
  {
    id: 'info',
    label: 'Spec / Info',
    shortLabel: 'SPEC',
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.16)',
    border: 'rgba(59, 130, 246, 0.45)',
    bgColor: 'rgba(59, 130, 246, 0.16)',
  },
  {
    id: 'sla',
    label: 'SLA / Latency',
    shortLabel: 'SLA',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.16)',
    border: 'rgba(16, 185, 129, 0.45)',
    bgColor: 'rgba(16, 185, 129, 0.16)',
  },
  {
    id: 'bottleneck',
    label: 'Bottleneck / Risk',
    shortLabel: 'RISK',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.18)',
    border: 'rgba(245, 158, 11, 0.48)',
    bgColor: 'rgba(245, 158, 11, 0.18)',
  },
  {
    id: 'security',
    label: 'Security / Auth',
    shortLabel: 'SEC',
    color: '#e11d48',
    bg: 'rgba(225, 29, 72, 0.16)',
    border: 'rgba(225, 29, 72, 0.45)',
    bgColor: 'rgba(225, 29, 72, 0.16)',
  },
  {
    id: 'todo',
    label: 'Todo / Question',
    shortLabel: 'TODO',
    color: '#8b5cf6',
    bg: 'rgba(139, 92, 246, 0.16)',
    border: 'rgba(139, 92, 246, 0.45)',
    bgColor: 'rgba(139, 92, 246, 0.16)',
  },
  {
    id: 'resolved',
    label: 'Resolved',
    shortLabel: 'DONE',
    color: '#64748b',
    bg: 'rgba(100, 116, 139, 0.16)',
    border: 'rgba(100, 116, 139, 0.45)',
    bgColor: 'rgba(100, 116, 139, 0.16)',
  },
] as const;

export const SYSTEM_NODE_NOTE_TAG_MAP: Record<SystemNodeNoteTag, SystemNodeNoteTagConfig> = {
  info: SYSTEM_NODE_NOTE_TAGS[0]!,
  sla: SYSTEM_NODE_NOTE_TAGS[1]!,
  bottleneck: SYSTEM_NODE_NOTE_TAGS[2]!,
  security: SYSTEM_NODE_NOTE_TAGS[3]!,
  todo: SYSTEM_NODE_NOTE_TAGS[4]!,
  resolved: SYSTEM_NODE_NOTE_TAGS[5]!,
};

export function isSystemNodeNoteTag(val: unknown): val is SystemNodeNoteTag {
  return typeof val === 'string' && (SYSTEM_NODE_NOTE_TAG_IDS as readonly string[]).includes(val);
}

export function sanitizeSystemNodeComment(raw: unknown): SystemNodeComment | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  if (typeof item.id !== 'string' || !item.id.trim()) return null;
  const id = item.id
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  if (!id) return null;
  const text = typeof item.text === 'string' ? item.text.trim().slice(0, 500) : '';
  if (!text) return null;
  const rawAuthor =
    typeof item.authorName === 'string' && item.authorName.trim()
      ? item.authorName
      : typeof item.author === 'string' && item.author.trim()
        ? item.author
        : 'Collaborator';
  const authorName = rawAuthor.trim().slice(0, 64);
  const parsedTime =
    typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
      ? Math.max(0, Math.round(item.createdAt))
      : typeof item.createdAt === 'string' && Number.isFinite(Date.parse(item.createdAt))
        ? Math.max(0, Math.round(Date.parse(item.createdAt)))
        : Date.now();
  const comment: SystemNodeComment = {
    id,
    authorName,
    author: authorName,
    text,
    createdAt: parsedTime,
  };
  if (typeof item.authorId === 'string' && item.authorId.trim()) {
    comment.authorId = item.authorId.trim().slice(0, 64);
  }
  if (typeof item.authorColor === 'string' && item.authorColor.trim()) {
    comment.authorColor = item.authorColor.trim().slice(0, 32);
  }
  if (isSystemNodeNoteTag(item.tag)) {
    comment.tag = item.tag;
  }
  if (typeof item.resolved === 'boolean' && item.resolved) {
    comment.resolved = true;
  }
  return comment;
}

export function openSystemNodeCommentCount(elem: SystemDesignElement): number {
  if (!elem.comments || elem.comments.length === 0) return 0;
  return elem.comments.filter((c) => !c.resolved).length;
}

export function hasSystemNodeAnnotations(elem: SystemDesignElement): boolean {
  return Boolean(
    (typeof elem.note === 'string' && elem.note.trim().length > 0) ||
    elem.noteTag !== undefined ||
    (elem.comments && elem.comments.length > 0),
  );
}
