/**
 * Server cap for one note body (`maxNoteBody` in
 * backend/internal/domains/learning/learning/api.go, measured in BYTES). One oversized row 400s the
 * whole /api/notes push and silently stalls every note's sync, so scratch
 * editors clamp before the store ever sees the value.
 */
export const SCRATCH_NOTE_MAX_BYTES = 50_000;

/**
 * The multi-scratch store's default markdown note (`DEFAULT_NOTE_ID` in
 * store/persistence/multiScratchStore.ts). It is the only scratch mirrored to
 * the account-synced notes row; every other scratch lives on this device.
 */
export const DEFAULT_SCRATCH_NOTE_ID = 'default-scratch-note';
