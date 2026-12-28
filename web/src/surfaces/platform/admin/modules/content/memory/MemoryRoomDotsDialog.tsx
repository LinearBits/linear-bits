/**
 * Place the decode dots for one memory-room plate.
 *
 * A room's SPEC says what is in the painting; nothing derivable says WHERE in a
 * given painting each cue ended up. Until an operator looks at the plate and
 * marks them, every dot a learner sees is positioned from the grammar's
 * composition law (§9) and labelled approximate. This dialog is the only place
 * those coordinates are ever authored — there is no importer, no generator and
 * no second UI — which is why every action here has a keyboard route as well as
 * a pointer one.
 *
 * Coordinates are percentages of the plate, matching the learner-facing
 * hotspot contract, so they survive any display size the painting is shown at.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2Icon, MapPinIcon, RefreshCwIcon, SaveIcon, Trash2Icon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { mutationErrorMessage } from '@admin/lib/mutationResult';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import {
  btnCls,
  dangerCls,
  UnsavedPill,
  useUnsavedChangesWarning,
  LoadingLine,
} from '@admin/shell/forms/adminFormUi';
import { countLabel } from '@/lib/utils/plural';
import { Dialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { decodeMemoryRoom } from '@/surfaces/learning/learn/memory-room/decoder/specDecode';
import type {
  MemoryRoomSceneBase,
  MemoryRoomSceneSpec,
} from '@/surfaces/learning/learn/memory-room/decoder/types';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import { AdminArtwork } from './AdminArtwork';
import {
  clearAdminMemoryRoomAnnotations,
  fetchAdminMemoryRoomAnnotations,
  saveAdminMemoryRoomAnnotations,
  validateMemoryRoomReason,
  type AdminMemoryRoomAnnotation,
} from './memoryRoomsApi';
import {
  COARSE_STEP,
  FALLBACK_ASPECT,
  FINE_STEP,
  fromPlacementList,
  NUDGE,
  placementsKey,
  roundPercent,
  toPlacementList,
  type PlacementDraft,
  type Point,
} from './memoryRoomDotsHelpers';
import { MemoryRoomDotsCueList, MemoryRoomDotsSelectedBar } from './MemoryRoomDotsCueList';
import { MemoryRoomDotsConfirmDialogs, MemoryRoomDotsFooter } from './MemoryRoomDotsFooter';

export function MemoryRoomDotsDialog({
  itemId,
  problemTitle,
  pluginId,
  room,
  roomLabel,
  canEdit,
  canDelete,
  onClose,
}: {
  itemId: string;
  problemTitle: string;
  pluginId?: string | undefined;
  room: ProblemMemoryRoom;
  /** Room name plus variant — the same label the card shows. */
  roomLabel: string;
  canEdit: boolean;
  canDelete: boolean;
  onClose: () => void;
}) {
  const runtime = useAppRuntime();
  const { toast } = useToast();
  const request = useLatestRequest();
  const plateRef = useRef<HTMLDivElement>(null);
  const dragFactRef = useRef<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [scene, setScene] = useState<MemoryRoomSceneSpec | null>(null);
  const [saved, setSaved] = useState<AdminMemoryRoomAnnotation | null>(null);
  const [placements, setPlacements] = useState<PlacementDraft>({});
  const [plateAligned, setPlateAligned] = useState(false);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [selectedFactId, setSelectedFactId] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<Point | null>(null);
  const [failedPlateSrc, setFailedPlateSrc] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [pendingClear, setPendingClear] = useState(false);
  const [pendingDiscard, setPendingDiscard] = useState(false);

  const load = useCallback(async () => {
    const id = request.begin();
    setLoading(true);
    setSaveError('');
    setConflict(false);
    try {
      const base: MemoryRoomSceneBase = {
        key: `${itemId}:${room.id}`,
        assetPath: room.imageLogicalPath,
        assetKey: room.imageAssetKey,
        title: problemTitle,
        roomName: room.name,
        kindLabel: 'Problem room',
        encoding: room.blurb,
        imageWidth: room.imageWidth,
        imageHeight: room.imageHeight,
      };
      const [decoded, rows] = await Promise.all([
        decodeMemoryRoom(itemId, pluginId, base, 'legacy', runtime),
        fetchAdminMemoryRoomAnnotations(),
      ]);
      if (!request.isLatest(id)) return;

      // Every plate revision comes back, so the row is matched on the asset key
      // as well: dots placed against a painting that has since been re-rendered
      // describe a picture nobody is looking at any more.
      const row =
        rows.find(
          (candidate) =>
            candidate.itemId === itemId &&
            candidate.roomId === room.id &&
            candidate.assetKey === room.imageAssetKey,
        ) ?? null;

      if (!decoded) {
        setScene(null);
        setSaved(row);
        setLoadError('This problem has no authored room spec, so it has no cues to place.');
        return;
      }

      setScene(decoded);
      setSaved(row);
      setPlacements(row ? fromPlacementList(row.placements) : {});
      setPlateAligned(row?.plateAligned ?? false);
      setNote(row?.note ?? '');
      setLoadError('');
    } catch (error) {
      if (!request.isLatest(id)) return;
      setLoadError(error instanceof Error ? error.message : 'Dot placements could not be loaded');
    } finally {
      if (request.isLatest(id)) setLoading(false);
    }
  }, [itemId, pluginId, problemTitle, request, room, runtime]);

  useEffect(() => {
    void load();
    return () => {
      request.begin();
    };
  }, [load, request]);

  const facts = useMemo(() => scene?.facts ?? [], [scene]);

  /**
   * Where the scene already puts each cue — the dot shown until an operator
   * places one. That is the coordinate measured off this plate where there is
   * one, and the composition law's zone where there is not, so the editor opens
   * on the dot the learner is actually looking at rather than on a guess.
   */
  const derived = useMemo(() => {
    const map = new Map<string, Point>();
    for (const hotspot of scene?.hotspots ?? []) {
      const key = hotspot.factId ?? hotspot.id;
      if (!map.has(key)) map.set(key, { x: hotspot.x, y: hotspot.y });
    }
    return map;
  }, [scene]);

  const draftList = useMemo(() => toPlacementList(facts, placements), [facts, placements]);
  const placedCount = draftList.length;
  const allPlaced = facts.length > 0 && placedCount === facts.length;

  /**
   * `plateAligned` claims the painting matches the spec. Half-placed dots are
   * not an aligned plate, and the server rejects the claim with no placements
   * at all, so the flag is derived rather than trusted from the checkbox.
   */
  const alignedNow = plateAligned && allPlaced;

  const dirty =
    placementsKey(draftList) !== placementsKey(saved?.placements ?? []) ||
    alignedNow !== (saved?.plateAligned ?? false) ||
    note.trim() !== (saved?.note ?? '');
  useUnsavedChangesWarning(dirty);

  // The catalog knows the plate's dimensions for most rooms; for the rest the
  // browser reports them once the painting loads. Either is exact — a guess is
  // not, so placement stays locked until one of them arrives.
  const aspect: Point | null = useMemo(() => {
    if (room.imageWidth && room.imageHeight) return { x: room.imageWidth, y: room.imageHeight };
    return naturalSize;
  }, [naturalSize, room.imageHeight, room.imageWidth]);

  const plateUnavailable = !room.imageUrl || failedPlateSrc === room.imageUrl;
  const canPlace = canEdit && facts.length > 0 && Boolean(aspect) && !plateUnavailable;
  const selectedPoint = selectedFactId
    ? (placements[selectedFactId] ?? derived.get(selectedFactId) ?? null)
    : null;
  const selectedPlaced = Boolean(selectedFactId && placements[selectedFactId]);

  const setPoint = useCallback((factId: string, x: number, y: number) => {
    setPlacements((prev) => ({
      ...prev,
      [factId]: { x: roundPercent(x), y: roundPercent(y) },
    }));
  }, []);

  const clearPoint = useCallback((factId: string) => {
    setPlacements((prev) => {
      if (!prev[factId]) return prev;
      const next = { ...prev };
      delete next[factId];
      return next;
    });
  }, []);

  /** Client coordinates → plate percentage, or null when the box has no size. */
  const pointToPercent = useCallback((clientX: number, clientY: number): Point | null => {
    const rect = plateRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: roundPercent(((clientX - rect.left) / rect.width) * 100),
      y: roundPercent(((clientY - rect.top) / rect.height) * 100),
    };
  }, []);

  // Drag tracked on the window rather than through pointer capture: a pointer
  // that leaves the plate mid-drag must still steer the dot, and releasing off
  // the dialog must still end the drag.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // `pointToPercent` reads the plate's rect, so resolving it straight out of
    // pointermove forced a layout flush and a state write per event. Coalesce
    // to one per frame and let the newest sample win — the dot can only paint
    // once a frame anyway.
    let pending: { clientX: number; clientY: number } | null = null;
    const apply = () => {
      const factId = dragFactRef.current;
      if (!factId || !pending) return;
      const point = pointToPercent(pending.clientX, pending.clientY);
      pending = null;
      if (point) setPoint(factId, point.x, point.y);
    };
    const frame = createAnimationFrameScheduler(apply);
    const onMove = (event: PointerEvent) => {
      if (!dragFactRef.current) return;
      pending = { clientX: event.clientX, clientY: event.clientY };
      frame.schedule();
    };
    const onEnd = () => {
      // Flush the last sample before dropping the drag: releasing inside the
      // same frame as the final pointermove must still land the dot there.
      apply();
      dragFactRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      frame.cancel();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [pointToPercent, setPoint]);

  const onPlateClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!canPlace || !selectedFactId) return;
    // A press that landed on a dot was a select-or-drag, not a new placement.
    if ((event.target as HTMLElement | null)?.closest?.('[data-room-dot]')) return;
    const point = pointToPercent(event.clientX, event.clientY);
    if (point) setPoint(selectedFactId, point.x, point.y);
  };

  /**
   * Keyboard parity. Arrow keys nudge the armed cue by 1%, or 0.1% with Shift;
   * a cue with no dot yet is placed at its derived spot first, so the whole
   * tool is reachable without ever touching the plate.
   */
  const onWorkspaceKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const direction = NUDGE[event.key];
    if (!direction || !canPlace || !selectedFactId) return;
    const current = placements[selectedFactId] ?? derived.get(selectedFactId);
    if (!current) return;
    event.preventDefault();
    const step = event.shiftKey ? FINE_STEP : COARSE_STEP;
    setPoint(selectedFactId, current.x + direction.x * step, current.y + direction.y * step);
  };

  const reasonIssue = validateMemoryRoomReason(reason);
  const missingAssetKey = !room.imageAssetKey;
  // A save that leaves a plate with dots empty is a clear, so the server holds
  // it to the same delete permission as Clear dots (403 without it).
  const clearsEveryDot = (saved?.placements.length ?? 0) > 0 && draftList.length === 0;
  const clearBlocked = clearsEveryDot && !canDelete;
  const saveDisabled =
    saving ||
    !canEdit ||
    !dirty ||
    conflict ||
    missingAssetKey ||
    plateUnavailable ||
    clearBlocked ||
    Boolean(reasonIssue) ||
    !scene;

  const onSave = async () => {
    if (!scene || saveDisabled) return;
    setSaving(true);
    setSaveError('');
    try {
      const res = await saveAdminMemoryRoomAnnotations(itemId, room.id, {
        // The plate the coordinates were read off, not the room: a republished
        // painting gets a new key and therefore starts with no dots.
        assetKey: room.imageAssetKey,
        placements: draftList,
        specGrammar: scene.grammar,
        plateAligned: alignedNow,
        note: note.trim() ? note.trim() : null,
        reason: reason.trim(),
        expectedVersion: saved?.version ?? 0,
      });
      if (!res.ok) {
        if (res.status === 409) {
          setConflict(true);
          setSaveError(
            'Someone else saved dots for this plate while this dialog was open. Saving now would overwrite work nobody can regenerate, so reload to see their placements first — that replaces the dots on screen with theirs.',
          );
          return;
        }
        setSaveError(mutationErrorMessage(res));
        return;
      }
      const row = res.data.annotation;
      setSaved(row);
      setPlacements(fromPlacementList(row.placements));
      setPlateAligned(row.plateAligned);
      setNote(row.note ?? '');
      setReason('');
      toast(`${roomLabel} dots saved`, 'good');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Dot placements could not be saved');
    } finally {
      setSaving(false);
    }
  };

  const onClear = async () => {
    const res = await clearAdminMemoryRoomAnnotations(itemId, room.id, reason.trim());
    if (!res.ok) throw new Error(mutationErrorMessage(res));
    setSaved(null);
    setPlacements({});
    setPlateAligned(false);
    setNote('');
    setReason('');
    setConflict(false);
    setSaveError('');
    toast(`${roomLabel} dots cleared`, 'good');
  };

  const dismiss = () => {
    if (saving) return false;
    if (dirty) {
      setPendingDiscard(true);
      return false;
    }
    return true;
  };

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        confirmDismiss={dismiss}
        icon={MapPinIcon}
        width="max-w-5xl"
        title={`Place dots — ${roomLabel}`}
        description={`${problemTitle} · ${placedCount} of ${countLabel(facts.length, 'cue')} placed on this plate`}
        footer={
          <>
            {dirty ? <UnsavedPill className="me-auto" /> : null}
            {canDelete && saved ? (
              <button
                tabIndex={0}
                type="button"
                className={dangerCls}
                disabled={saving || Boolean(reasonIssue)}
                title={reasonIssue || 'Delete every dot placed on this room'}
                onClick={() => setPendingClear(true)}
              >
                <Trash2Icon className="h-3.5 w-3.5" /> Clear dots
              </button>
            ) : null}
            <button
              tabIndex={saving ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={saving}
              onClick={() => {
                if (dismiss()) onClose();
              }}
            >
              Close
            </button>
            <button
              tabIndex={saveDisabled ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={saveDisabled}
              aria-label={`Save dots for ${roomLabel}`}
              onClick={() => void onSave()}
            >
              {saving ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <SaveIcon className="h-3.5 w-3.5" />
              )}
              Save dots
            </button>
          </>
        }
      >
        {loading ? (
          <div className="flex justify-center py-10">
            <LoadingLine>Loading plate and spec…</LoadingLine>
          </div>
        ) : (
          <div className="space-y-3">
            {loadError ? (
              <div className="space-y-2 rounded-lg border border-dashed border-edge p-4">
                <p role="alert" className="text-xs text-bad">
                  {loadError}
                </p>
                <button tabIndex={0} type="button" className={btnCls} onClick={() => void load()}>
                  <RefreshCwIcon className="h-3.5 w-3.5" /> Retry
                </button>
              </div>
            ) : null}

            {scene ? (
              <div
                className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_17rem]"
                onKeyDown={onWorkspaceKeyDown}
              >
                <div className="space-y-2">
                  {/*
                   * The box's aspect ratio MUST equal the plate's own.
                   * `object-contain` letterboxes as soon as they differ: the
                   * painting then sits inside a band of empty box, and a click
                   * this tool records as a percentage of the BOX is read back by
                   * the learner page as a percentage of the IMAGE. Matching
                   * the aspect collapses the two frames onto each other.
                   */}
                  <div
                    ref={plateRef}
                    className="relative w-full overflow-hidden rounded-lg border border-edge bg-panel2"
                    style={{
                      aspectRatio: `${(aspect ?? FALLBACK_ASPECT).x} / ${(aspect ?? FALLBACK_ASPECT).y}`,
                    }}
                    onClick={onPlateClick}
                  >
                    <AdminArtwork
                      src={room.imageUrl}
                      alt={`${roomLabel} plate`}
                      className="absolute inset-0 h-full w-full object-contain"
                      fallbackClassName="absolute inset-0 h-full w-full"
                      fallbackLabel={`${roomLabel} plate unavailable`}
                      onLoad={(event) => {
                        const image = event.currentTarget;
                        if (image.naturalWidth > 0 && image.naturalHeight > 0) {
                          setNaturalSize({ x: image.naturalWidth, y: image.naturalHeight });
                        }
                      }}
                      onError={() => setFailedPlateSrc(room.imageUrl)}
                      onRetry={() => setFailedPlateSrc(null)}
                    />
                    {!plateUnavailable
                      ? facts.map((fact, index) => {
                          const point = placements[fact.id] ?? derived.get(fact.id);
                          if (!point) return null;
                          const placed = Boolean(placements[fact.id]);
                          const selected = selectedFactId === fact.id;
                          return (
                            <div
                              key={fact.id}
                              data-room-dot={fact.id}
                              title={`${index + 1}. ${fact.label} — ${placed ? 'placed' : 'derived'}`}
                              aria-hidden="true"
                              className={cn(
                                'absolute grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border text-[10px] font-bold',
                                placed
                                  ? 'cursor-grab border-accent bg-accent text-accent-contrast'
                                  : 'cursor-pointer border-dashed border-ink3 bg-[color:color-mix(in_srgb,var(--surface)_80%,transparent)] text-ink3',
                                selected &&
                                  'ring-2 ring-[color:color-mix(in_srgb,var(--accent)_60%,transparent)]',
                              )}
                              style={{ left: `${point.x}%`, top: `${point.y}%` }}
                              onPointerDown={(event) => {
                                if (!canPlace) return;
                                event.preventDefault();
                                setSelectedFactId(fact.id);
                                dragFactRef.current = fact.id;
                              }}
                            >
                              {index + 1}
                            </div>
                          );
                        })
                      : null}
                  </div>

                  <MemoryRoomDotsSelectedBar
                    selectedFactId={selectedFactId}
                    selectedPoint={selectedPoint}
                    selectedPlaced={selectedPlaced}
                    canPlace={canPlace}
                    onPlaceDerived={() => {
                      if (!selectedFactId) return;
                      const spot = derived.get(selectedFactId);
                      if (spot) setPoint(selectedFactId, spot.x, spot.y);
                    }}
                    onClearPoint={() => {
                      if (selectedFactId) clearPoint(selectedFactId);
                    }}
                  />
                </div>

                <MemoryRoomDotsCueList
                  roomLabel={roomLabel}
                  facts={facts}
                  placements={placements}
                  selectedFactId={selectedFactId}
                  onSelect={setSelectedFactId}
                />
              </div>
            ) : null}

            {scene ? (
              <MemoryRoomDotsFooter
                missingAssetKey={missingAssetKey}
                hasAspect={Boolean(aspect)}
                alignedNow={alignedNow}
                canEdit={canEdit}
                allPlaced={allPlaced}
                factsCount={facts.length}
                placedCount={placedCount}
                onPlateAlignedChange={setPlateAligned}
                reason={reason}
                onReasonChange={setReason}
                note={note}
                onNoteChange={setNote}
                saving={saving}
                clearBlocked={clearBlocked}
                saveError={saveError}
                conflict={conflict}
                onReload={() => void load()}
              />
            ) : null}
          </div>
        )}
      </Dialog>
      <MemoryRoomDotsConfirmDialogs
        roomLabel={roomLabel}
        pendingClear={pendingClear}
        onCloseClear={() => setPendingClear(false)}
        onConfirmClear={onClear}
        pendingDiscard={pendingDiscard}
        onCloseDiscard={() => setPendingDiscard(false)}
        onConfirmDiscard={onClose}
      />
    </>
  );
}
