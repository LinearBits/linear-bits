import { STORAGE_KEYS } from '@/store/storageKeys';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { utf8Bytes } from '@/store/persistence/sync/requestBudget';
import { plainTextFromNoteBlocks } from '@/store/persistence/scratchNoteBlocks';
import { isScratchViewId } from '@/store/persistence/scratchViews';
import { DEFAULT_NOTE_ID, GUEST_SCRATCH_SCOPE, normalizeScratch } from './defaults';
import { emit, multiScratchRuntime, persistState, scratchWithSavedNote } from './state';
import type { ScratchItem } from './types';

export function exportScratchFile(
  scratchOrId: string | ScratchItem,
): { filename: string; content: string; mimeType: string } | null {
  const found =
    typeof scratchOrId === 'string'
      ? multiScratchRuntime.state.scratches.find((s) => s.id === scratchOrId)
      : scratchOrId;
  if (!found) return null;
  const scratch = typeof scratchOrId === 'string' ? scratchWithSavedNote(found) : found;

  const slug =
    scratch.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'scratch';
  let ext = 'ts';
  let mimeType = 'text/plain';

  if (scratch.type === 'code') {
    switch (scratch.codeLang) {
      case 'python':
        ext = 'py';
        mimeType = 'text/x-python';
        break;
      case 'javascript':
        ext = 'js';
        mimeType = 'text/javascript';
        break;
      case 'go':
        ext = 'go';
        mimeType = 'text/x-go';
        break;
      case 'java':
        ext = 'java';
        mimeType = 'text/x-java';
        break;
      default:
        ext = 'ts';
        mimeType = 'text/typescript';
        break;
    }
  } else if (scratch.type === 'markdown') {
    ext = 'md';
    mimeType = 'text/markdown';
  } else if (scratch.type === 'whiteboard') {
    ext = 'excalidraw.json';
    mimeType = 'application/json';
  }

  return {
    filename: `${slug}.${ext}`,
    // A block note exports its readable text; the backup JSON keeps the blocks.
    content:
      scratch.noteFormat === 'blocks' ? plainTextFromNoteBlocks(scratch.content) : scratch.content,
    mimeType,
  };
}

function triggerFileDownload(filename: string, content: string, mimeType: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    return true;
  } catch {
    return false;
  }
}

export function downloadScratch(scratchOrId: string | ScratchItem): boolean {
  const file = exportScratchFile(scratchOrId);
  if (!file) return false;
  return triggerFileDownload(file.filename, file.content, file.mimeType);
}

export function exportAllScratchesJson(): string {
  const { scratches } = multiScratchRuntime.state;
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    scratchCount: scratches.length,
    scratches: scratches.map(scratchWithSavedNote),
  };
  return JSON.stringify(payload, null, 2);
}

function unclaimedLegacyScratches(): unknown[] {
  const storage = safeLocalStorage();
  if (!storage || multiScratchRuntime.scratchScope === GUEST_SCRATCH_SCOPE) return [];
  try {
    if (storage.getItem(STORAGE_KEYS.MULTI_SCRATCH_LEGACY_CLAIMED)) return [];
    const raw = storage.getItem(STORAGE_KEYS.MULTI_SCRATCH_STORE);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed)
      ? parsed.filter(
          (value) =>
            value !== null &&
            typeof value === 'object' &&
            'id' in value &&
            typeof value.id === 'string' &&
            value.id !== DEFAULT_NOTE_ID,
        )
      : [];
  } catch {
    return [];
  }
}

export function getRecoverableLegacyScratchCount(): number {
  return unclaimedLegacyScratches().length;
}

/**
 * What one backup import may add. A backup file is user-supplied, and the pad is
 * one localStorage blob beside everything else Learn keeps there: an unbounded
 * import filled the quota, after which every later save of the pad failed.
 */
export const SCRATCH_IMPORT_MAX_ITEMS = 500;
export const SCRATCH_IMPORT_MAX_BYTES = 2 * 1024 * 1024;

type ScratchImportLimits = { maxItems: number; maxBytes: number };
type ScratchImportResult = { importedCount: number; errors: string[] };

function megabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function importScratchList(
  rawList: readonly unknown[],
  limits: ScratchImportLimits | null,
): ScratchImportResult {
  const errors: string[] = [];
  if (limits && rawList.length > limits.maxItems) {
    return {
      importedCount: 0,
      errors: [
        `This backup has ${rawList.length.toLocaleString()} scratches; one import can add at most ${limits.maxItems}. Split the backup and import it in parts.`,
      ],
    };
  }
  try {
    const { state } = multiScratchRuntime;
    const seenIds = new Set(state.scratches.map((s) => s.id));
    const imported: ScratchItem[] = [];

    for (let i = 0; i < rawList.length; i++) {
      const raw = rawList[i];
      let normalized = normalizeScratch(raw, () => {
        multiScratchRuntime.migratedOnLoad = true;
      });
      if (!normalized) {
        errors.push(`Item #${i + 1} was invalid or missing required fields`);
        continue;
      }
      if (seenIds.has(normalized.id) || isScratchViewId(normalized.id)) {
        normalized = {
          ...normalized,
          id: `scratch-imported-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: `${normalized.title} (Imported)`,
        };
      }
      seenIds.add(normalized.id);
      imported.push(normalized);
    }

    // Imported rows are persisted just below; their note conversion is not a load.
    multiScratchRuntime.migratedOnLoad = false;
    if (limits && imported.length > 0) {
      const bytes = utf8Bytes(JSON.stringify(imported));
      if (bytes > limits.maxBytes) {
        return {
          importedCount: 0,
          errors: [
            `This backup holds ${megabytes(bytes)} of scratches; one import can add at most ${megabytes(limits.maxBytes)}. Import a smaller backup.`,
          ],
        };
      }
    }
    if (imported.length > 0) {
      multiScratchRuntime.state = {
        ...state,
        scratches: [...imported, ...state.scratches],
        columns: [imported[0]!.id, ...state.columns.slice(1)],
        activeId: imported[0]!.id,
      };
      persistState();
      emit();
    }

    return { importedCount: imported.length, errors };
  } catch (err) {
    return {
      importedCount: 0,
      errors: [err instanceof Error ? err.message : 'Invalid JSON format'],
    };
  }
}

export function recoverLegacyScratches(): { importedCount: number; errors: string[] } {
  const storage = safeLocalStorage();
  const legacy = unclaimedLegacyScratches();
  if (!storage || legacy.length === 0) return { importedCount: 0, errors: [] };
  const result = importScratchList(legacy, null);
  if (result.importedCount > 0) {
    try {
      storage.setItem(STORAGE_KEYS.MULTI_SCRATCH_LEGACY_CLAIMED, multiScratchRuntime.scratchScope);
    } catch {
      result.errors.push('The recovery marker could not be saved on this device');
    }
  }
  return result;
}

export function importScratchesFromJson(jsonString: string): ScratchImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch (err) {
    return {
      importedCount: 0,
      errors: [err instanceof Error ? err.message : 'Invalid JSON format'],
    };
  }
  const rawList: unknown[] | null = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as { scratches?: unknown } | null)?.scratches)
      ? (parsed as { scratches: unknown[] }).scratches
      : null;
  if (!rawList) {
    return {
      importedCount: 0,
      errors: ['Invalid scratchpad backup: Expected array of scratches or { scratches: [] }'],
    };
  }
  return importScratchList(rawList, {
    maxItems: SCRATCH_IMPORT_MAX_ITEMS,
    maxBytes: SCRATCH_IMPORT_MAX_BYTES,
  });
}
