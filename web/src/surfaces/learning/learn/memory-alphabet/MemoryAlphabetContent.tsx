import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
} from 'react';
import type { MemoryAlphabetMode } from '@/lib/navigation/memoryAlphabetRoute';
import { recordEngagement } from '@/lib/analytics/engagement';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import {
  MEMORY_ALPHABET_GUEST_OWNER,
  useMemoryAlphabetChoices,
  useMemoryAlphabetLanguage,
  type MemoryAlphabetChoices,
} from '@/store/user-prefs/memoryAlphabetPrefs';
import type { MemoryAlphabetRoom } from '@/store/user-prefs/memoryAlphabetRoom';
import type { MemoryAlphabetStory } from '@/store/user-prefs/memoryAlphabetStories';
import { ALPHABET_STUDIO_TEXT } from './alphabetStudioText';
import type { ConnectionFilter } from './memoryAlphabetTools';
import {
  MEMORY_ALPHABET_BACKUP_MAX_BYTES,
  readMemoryAlphabetBackup,
  serializeMemoryAlphabetBackup,
} from './alphabetBackup';
import { saveBlob } from './saveBlob';
import { MemoryAlphabetLocaleProvider } from './memoryAlphabetLocale';
import {
  MEMORY_ALPHABET_TEMPLATES,
  type MemoryAlphabetTemplateId,
} from './memoryAlphabetTemplates';
import { PegPickerPopover } from './PegPickerPopover';
import { ALL_PEGS, countChosen } from './pegs';
import {
  filterShownPegs,
  hasUnsavedWork,
  nextEmptyPeg,
  pickerCollection,
  type BoardMode,
  type PegFilter,
} from './memoryAlphabetContentModel';
import {
  useAlphabetMode,
  useBeforeUnloadWarning,
  useLatestHandler,
  usePrintPlates,
} from './memoryAlphabetContentHooks';
import { MemoryAlphabetContentHeader } from './MemoryAlphabetContentHeader';
import { MemoryAlphabetContentNotices } from './MemoryAlphabetContentNotices';
import { MemoryAlphabetContentToolbar } from './MemoryAlphabetContentToolbar';
import { MemoryAlphabetContentStages } from './MemoryAlphabetContentStages';
import { MemoryAlphabetContentStarters } from './MemoryAlphabetContentStarters';
import { MemoryAlphabetContentLibraryFooter } from './MemoryAlphabetContentLibraryFooter';
import { MemoryAlphabetContentPanels } from './MemoryAlphabetContentPanels';
import { MemoryAlphabetContentFooter } from './MemoryAlphabetContentFooter';
import { MemoryAlphabetContentPrintSheet } from './MemoryAlphabetContentPrintSheet';
import './memory-alphabet-studio.css';

export function MemoryAlphabetContent() {
  const auth = useAuthOptional();
  const { canMark, canSave, savesToAccount, needsSignIn, pending, planUnresolved, requireAccount } =
    usePersonalizationAccess();
  // Saving to the account is the Pro step; everyone who can save keeps the
  // alphabet in this browser until then.
  const requiresPro = !needsSignIn && !canMark && !planUnresolved;
  const signedInId = auth && !auth.isAnonymous ? auth.userId : null;
  // A verdict that goes back to pending for the same account (auth re-checking
  // after a backend flap) must keep the account document: switching to guest
  // empties it and the unsaved edits are gone when the account reloads.
  const confirmedAccount = useRef<string | null>(null);
  useEffect(() => {
    if (savesToAccount && signedInId) confirmedAccount.current = signedInId;
    else if (!pending || signedInId !== confirmedAccount.current) confirmedAccount.current = null;
  }, [savesToAccount, pending, signedInId]);
  const holdAccount = pending && signedInId != null && confirmedAccount.current === signedInId;
  const prefs = useMemoryAlphabetChoices({
    userId: savesToAccount || holdAccount ? signedInId : null,
    loading: auth?.loading ?? false,
    identityEpoch: auth?.identityEpoch ?? 0,
    localOwner: canSave
      ? signedInId
        ? `account:${signedInId}`
        : MEMORY_ALPHABET_GUEST_OWNER
      : null,
  });
  const [language, setLanguage] = useMemoryAlphabetLanguage();
  const t = ALPHABET_STUDIO_TEXT[language];
  const { choices, hooks } = prefs;
  const { mode, shownModes, goToMode } = useAlphabetMode();
  useEffect(() => {
    recordEngagement('alphabet_viewed', {
      section: 'memory_alphabet',
      feature: 'alphabet',
      action: 'open',
      contentId: mode,
    });
  }, [mode]);
  const [filter, setFilter] = useState<PegFilter>('all');
  const [query, setQuery] = useState('');
  const [connection, setConnection] = useState<ConnectionFilter>('all');
  const [pictureSize, setPictureSize] = useState(136);
  const [boardMode, setBoardMode] = useState<BoardMode>('atlas');
  const [selectedId, setSelectedId] = useState(ALL_PEGS[0]!.id);
  const [templateId, setTemplateId] = useState<MemoryAlphabetTemplateId>('classic');
  const [keepChoices, setKeepChoices] = useState(true);
  const [undo, setUndo] = useState<typeof prefs.document | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [storyEditorRevision, setStoryEditorRevision] = useState(0);
  const [status, setStatus] = useState('');
  const [importError, setImportError] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [storyDraftDirty, setStoryDraftDirty] = useState(false);
  const [roomDraftDirty, setRoomDraftDirty] = useState(false);
  const [customRoomOpen, setCustomRoomOpen] = useState(false);
  const roomSavePreparation = useRef<(() => boolean) | null>(null);
  const registerRoomSave = useCallback((prepare: (() => boolean) | null) => {
    roomSavePreparation.current = prepare;
  }, []);
  const storySavePreparation = useRef<(() => boolean) | null>(null);
  const registerStorySave = useCallback((prepare: (() => boolean) | null) => {
    storySavePreparation.current = prepare;
  }, []);
  const [focusToken, setFocusToken] = useState(0);
  const [pickerMode, setPickerMode] = useState<MemoryAlphabetMode | null>(null);
  const pickerOpen = pickerMode === mode;
  const closePicker = useCallback(() => setPickerMode(null), []);
  const [spelledQueue, setSpelledQueue] = useState<readonly string[]>([]);
  const restoreBoardFocus = useRef(false);
  const [pickerAnchor, setPickerAnchor] = useState<HTMLElement | null>(null);
  const identity = `${auth?.userId ?? 'guest'}:${auth?.identityEpoch ?? 0}`;
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const selected = ALL_PEGS.find((peg) => peg.id === selectedId) ?? ALL_PEGS[0]!;
  const selectedCollection = pickerCollection(mode, selected, spelledQueue);
  const total = countChosen(ALL_PEGS, choices);
  const busy = prefs.saveStatus === 'loading' || prefs.saveStatus === 'saving';
  const editingDisabled = !prefs.canEdit || Boolean(auth?.impersonating);
  const draftsDirty = storyDraftDirty || roomDraftDirty;
  const template = MEMORY_ALPHABET_TEMPLATES.find((item) => item.id === templateId)!;
  const shown = useMemo(
    () => filterShownPegs(choices, hooks, filter, query, connection),
    [choices, filter, hooks, query, connection],
  );
  const shownByKind = useMemo(
    () => ({
      number: shown.filter((peg) => peg.kind === 'number'),
      letter: shown.filter((peg) => peg.kind === 'letter'),
    }),
    [shown],
  );

  useEffect(() => {
    setUndo(null);
    setConfirmReset(false);
    setConfirmUndo(false);
    setStatus('');
    setImportError('');
    setStoryDraftDirty(false);
    setRoomDraftDirty(false);
  }, [identity]);

  useBeforeUnloadWarning(
    hasUnsavedWork({
      signingIn,
      draftsDirty,
      // A browser copy already holds every committed edit.
      hasUnsavedChanges: !prefs.keptLocally && prefs.hasUnsavedChanges,
      saveStatus: prefs.keptLocally ? 'saved' : prefs.saveStatus,
      chosen: total,
      stories: prefs.stories.length,
      roomItems: prefs.room.items.length,
    }),
  );

  const rememberUndo = () => {
    const document = prefs.getDocumentSnapshot();
    if (document) setUndo(document);
    setConfirmReset(false);
    setConfirmUndo(false);
  };
  const select = (id: string, focus = false) => {
    setSelectedId(id);
    goToMode('build');
    setPickerMode('build');
    const anchor = document.getElementById(`alphabet-card-${id}`);
    setPickerAnchor(anchor);
    if (!anchor) {
      setFilter('all');
      setQuery('');
      setConnection('all');
    }
    if (focus) setFocusToken((value) => value + 1);
  };
  useEffect(() => {
    if (!pickerMode) return;
    if (pickerMode !== mode) {
      setPickerMode(null);
      return;
    }
    if (mode !== 'build') return;
    const anchor = document.getElementById(`alphabet-card-${selectedId}`);
    setPickerAnchor(anchor);
    anchor?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
    if (!anchor) {
      restoreBoardFocus.current = true;
      setPickerMode(null);
    }
  }, [pickerMode, selectedId, mode, shown]);
  useEffect(() => {
    if (!pickerOpen && restoreBoardFocus.current) {
      restoreBoardFocus.current = false;
      const nextCard = document.querySelector<HTMLButtonElement>(
        '.mas-card[data-front], .mas-card',
      );
      (nextCard ?? document.getElementById('alphabet-search'))?.focus();
    }
  }, [pickerOpen]);
  useEffect(() => {
    setPickerMode(null);
  }, [identity]);
  const [printPlates, setPrintPlates] = usePrintPlates();
  const switchMode = (next: MemoryAlphabetMode) => {
    setPickerMode(null);
    goToMode(next);
  };
  const choose = (id: string, value: string) => {
    rememberUndo();
    prefs.choose(id, value);
    setStatus(t.updated);
  };
  const nextEmpty = () => {
    const next = nextEmptyPeg(selectedId, choices);
    if (next) select(next.id, true);
  };
  const prepareDrafts = () => {
    for (const [draftMode, ref] of [
      ['room', roomSavePreparation],
      ['stories', storySavePreparation],
    ] as const) {
      if (ref.current && !ref.current()) {
        setPickerMode(null);
        goToMode(draftMode);
        if (draftMode === 'room') setCustomRoomOpen(true);
        return false;
      }
    }
    return true;
  };
  const requestSave = () => {
    if (!prepareDrafts()) return;
    if (!canMark && !needsSignIn) {
      requireAccount();
      return;
    }
    // Pro on "keep on this device": the browser copy is the save.
    if (canMark && !savesToAccount && !needsSignIn) return;
    if (!prefs.isSignedIn) {
      const prepared = prefs.prepareSignIn();
      setSigningIn(prepared);
      openAuthDialog({
        source: 'memory-alphabet',
        tab: 'signup',
        onClose: ({ signedIn }) => {
          setSigningIn(false);
          if (!signedIn) prefs.cancelSignInDraft();
        },
      });
    } else if (!editingDisabled) void prefs.save();
  };
  const resetDraftEditors = () => {
    setStoryEditorRevision((revision) => revision + 1);
    setStoryDraftDirty(false);
    setRoomDraftDirty(false);
    setConfirmUndo(false);
  };
  const importGuestDraft = () => {
    if (editingDisabled || busy || !prepareDrafts()) return;
    const previous = prefs.getDocumentSnapshot();
    if (!previous || !prefs.importGuestDraft()) return;
    setUndo(previous);
    resetDraftEditors();
    setStatus(t.imported);
  };
  const retry = () => {
    if (busy || auth?.impersonating) return;
    if (!prefs.canEdit || prepareDrafts()) void prefs.retry();
  };
  const applyTemplate = () => {
    rememberUndo();
    prefs.replaceAll(keepChoices ? { ...template.choices, ...choices } : template.choices);
    setStatus(t.applied);
  };
  const onImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || editingDisabled || busy) return;
    const importingIdentity = identity;
    try {
      if (file.size > MEMORY_ALPHABET_BACKUP_MAX_BYTES) throw new Error('oversize');
      const read = readMemoryAlphabetBackup(JSON.parse(await file.text()));
      if (!read) throw new Error('invalid');
      const data = read.document;
      if (identityRef.current !== importingIdentity) return;
      if (!prepareDrafts()) return;
      const previous = prefs.getDocumentSnapshot();
      if (!previous || !prefs.replaceDocument(data)) throw new Error('invalid');
      setUndo(previous);
      resetDraftEditors();
      setImportError('');
      setStatus(
        read.skipped > 0 ? t.importSkipped.replace('{count}', String(read.skipped)) : t.importDone,
      );
    } catch {
      if (identityRef.current === importingIdentity) setImportError(t.importError);
    }
  };
  const download = () => {
    if (editingDisabled || busy || !prepareDrafts()) return;
    const snapshot = prefs.getDocumentSnapshot();
    if (!snapshot) return;
    const json = serializeMemoryAlphabetBackup(snapshot);
    if (!json) {
      setImportError(t.downloadTooLarge);
      return;
    }
    setImportError('');
    saveBlob(new Blob([json], { type: 'application/json' }), 'my-memory-alphabet.json');
  };
  const performUndo = () => {
    if (!undo || editingDisabled || busy) return;
    if (!prefs.replaceDocument(undo)) return;
    setUndo(null);
    resetDraftEditors();
    setStatus('');
  };
  const selectPeg = useLatestHandler(select);
  const selectSpelledPeg = useLatestHandler((id: string, queue: readonly string[] = [id]) => {
    const anchor = document.querySelector<HTMLElement>('#alphabet-panel-spell .peg-speller__input');
    if (!anchor) return;
    setSpelledQueue(queue);
    setSelectedId(id);
    setPickerAnchor(anchor);
    setPickerMode('spell');
    setFocusToken((value) => value + 1);
  });
  const requestSaveFromPanel = useLatestHandler(requestSave);
  const openHousePicker = useCallback((pegId: string, anchor: HTMLButtonElement) => {
    setSelectedId(pegId);
    setPickerAnchor(anchor);
    setPickerMode('room');
    setFocusToken((value) => value + 1);
  }, []);
  const replaceRoom = useLatestHandler((room: MemoryAlphabetRoom) => {
    const previous = prefs.getDocumentSnapshot();
    if (!prefs.replaceRoom(room)) return false;
    if (previous) setUndo(previous);
    setConfirmReset(false);
    return true;
  });
  const keepStory = useLatestHandler((story: MemoryAlphabetStory) => {
    const previous = prefs.getDocumentSnapshot();
    if (!prefs.upsertStory(story)) return false;
    if (previous) setUndo(previous);
    setConfirmReset(false);
    return true;
  });
  const removeStory = useLatestHandler((id: string) => {
    rememberUndo();
    prefs.removeStory(id);
  });
  const applyCast = useLatestHandler((cast: MemoryAlphabetChoices, preserve: boolean) => {
    rememberUndo();
    prefs.replaceAll(preserve ? { ...cast, ...choices } : { ...choices, ...cast });
    setStatus(t.castApplied);
  });
  const connectNumbersAction = useMemo(
    () => ({
      label: t.connectNumbers,
      onClick: () => {
        setPickerMode(null);
        goToMode('stories');
        document.getElementById('alphabet-tab-stories')?.focus();
      },
    }),
    [t.connectNumbers, goToMode],
  );

  return (
    <MemoryAlphabetLocaleProvider key={identity} language={language}>
      <div
        className="ma-page__inner ma-studio"
        lang={language}
        dir={language === 'ar' ? 'rtl' : 'ltr'}
        data-mode={mode}
        data-board={boardMode}
        style={{ '--mas-art-size': `${pictureSize}px` } as CSSProperties}
      >
        <MemoryAlphabetContentHeader
          t={t}
          language={language}
          onLanguageChange={setLanguage}
          mode={mode}
          onModeChange={switchMode}
          total={total}
          saveStatus={prefs.saveStatus}
          isSignedIn={prefs.isSignedIn}
          requiresPro={requiresPro}
          saveLocked={requiresPro}
          draftsDirty={draftsDirty}
          busy={busy}
          saveDisabled={editingDisabled || busy}
          onSave={requestSave}
        />

        <MemoryAlphabetContentNotices
          t={t}
          prefs={prefs}
          requiresPro={requiresPro}
          actionsDisabled={editingDisabled || busy}
          impersonating={Boolean(auth?.impersonating)}
          onImportGuestDraft={importGuestDraft}
          onRetry={retry}
          importError={importError}
          status={status}
          canUndo={Boolean(undo)}
          onUndo={() => {
            if (draftsDirty) setConfirmUndo(true);
            else performUndo();
          }}
          confirmUndo={confirmUndo}
          onCancelUndo={() => setConfirmUndo(false)}
          onConfirmUndo={performUndo}
        />

        <div className="mas-stage">
          <section
            role="tabpanel"
            id="alphabet-panel-build"
            aria-labelledby="alphabet-tab-build"
            hidden={mode !== 'build'}
          >
            <fieldset className="mas-workspace" disabled={editingDisabled}>
              <legend className="sr-only">{t.build}</legend>
              <div className="mas-library">
                <MemoryAlphabetContentToolbar
                  t={t}
                  language={language}
                  boardMode={boardMode}
                  onBoardModeChange={setBoardMode}
                  query={query}
                  onQueryChange={setQuery}
                  filter={filter}
                  onFilterChange={setFilter}
                  connection={connection}
                  onConnectionChange={setConnection}
                  pictureSize={pictureSize}
                  onPictureSizeChange={setPictureSize}
                  total={total}
                />
                <MemoryAlphabetContentStages
                  t={t}
                  shownByKind={shownByKind}
                  choices={choices}
                  previewChoices={template.choices}
                  pickerOpen={pickerOpen}
                  selectedId={selectedId}
                  onSelect={selectPeg}
                  query={query}
                  connection={connection}
                  boardMode={boardMode}
                  active={mode === 'build'}
                  connectNumbersAction={connectNumbersAction}
                />
                <MemoryAlphabetContentStarters
                  t={t}
                  active={mode === 'build'}
                  templateId={templateId}
                  onTemplateChange={setTemplateId}
                  keepChoices={keepChoices}
                  onKeepChoicesChange={setKeepChoices}
                  onApply={applyTemplate}
                />
                <MemoryAlphabetContentLibraryFooter
                  t={t}
                  empty={shown.length === 0}
                  onClearSearch={() => {
                    setQuery('');
                    setFilter('all');
                    setConnection('all');
                  }}
                  onNextEmpty={nextEmpty}
                  nextDisabled={total === ALL_PEGS.length || editingDisabled}
                  resetDisabled={total === 0 && Object.keys(hooks).length === 0}
                  confirmReset={confirmReset}
                  onConfirmResetChange={setConfirmReset}
                  onReset={() => {
                    rememberUndo();
                    prefs.clearAll();
                    setStatus(t.cleared);
                  }}
                />
              </div>
            </fieldset>
            <PegPickerPopover
              open={pickerOpen}
              onOpenChange={closePicker}
              anchor={pickerAnchor}
              disabled={editingDisabled}
              peg={selected}
              chosenId={choices[selected.id]}
              onChoose={choose}
              onClear={(id) => {
                rememberUndo();
                prefs.clearChoice(id);
              }}
              onStep={(delta) => {
                const index = selectedCollection.indexOf(selected);
                const next = selectedCollection[index + delta];
                if (next) {
                  if (mode === 'room' || mode === 'spell') {
                    setSelectedId(next.id);
                    setFocusToken((value) => value + 1);
                  } else select(next.id, true);
                }
              }}
              position={{
                index: selectedCollection.indexOf(selected),
                total: selectedCollection.length,
              }}
              focusPickerToken={focusToken}
              hook={hooks[selected.id]}
              onSaveHook={(id, hook) => {
                rememberUndo();
                prefs.setHook(id, hook);
              }}
              onClearHook={(id) => {
                rememberUndo();
                prefs.clearHook(id);
              }}
            />
          </section>

          <MemoryAlphabetContentPanels
            t={t}
            language={language}
            mode={mode}
            shownModes={shownModes}
            choices={choices}
            isSignedIn={prefs.isSignedIn}
            disabled={editingDisabled || busy}
            editorRevision={storyEditorRevision}
            onRequestSave={requestSaveFromPanel}
            selectedId={selectedId}
            onChooseHousePeg={openHousePicker}
            customRoomOpen={customRoomOpen}
            onCustomRoomOpenChange={setCustomRoomOpen}
            room={prefs.room}
            onReplaceRoom={replaceRoom}
            onRoomSavePreparationChange={registerRoomSave}
            onRoomDraftDirtyChange={setRoomDraftDirty}
            stories={prefs.stories}
            onKeepStory={keepStory}
            onRemoveStory={removeStory}
            onApplyCast={applyCast}
            onStorySavePreparationChange={registerStorySave}
            onStoryDraftDirtyChange={setStoryDraftDirty}
            onSelectSpelledPeg={selectSpelledPeg}
            total={total}
            onGoToMode={goToMode}
          />
          <MemoryAlphabetContentFooter
            t={t}
            canSave={prefs.isSignedIn}
            requiresPro={requiresPro}
            disabled={editingDisabled || busy}
            onDownload={download}
            onBeforeRestore={prepareDrafts}
            onImport={(event) => void onImport(event)}
            onPrint={() => {
              setPrintPlates(true);
              window.setTimeout(() => window.print(), 0);
            }}
          />
        </div>
        <MemoryAlphabetContentPrintSheet
          title={t.title}
          choices={choices}
          hooks={hooks}
          plates={printPlates}
        />
      </div>
    </MemoryAlphabetLocaleProvider>
  );
}
