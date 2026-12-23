/**
 * ta-command-palette — a ⌘K / Ctrl-K overlay that makes the whole drill operable
 * from the keyboard: toggle any feature, jump to a section by name, restart,
 * switch flow, peek. Renders nothing until invoked (so it adds zero footer
 * clutter), traps focus while open, filters by substring, and runs the selected
 * command on Enter. Mounted only when the commandPalette pref is on.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeftIcon, SearchIcon } from 'lucide-react';
import { listFocusables, tabWrapTarget } from '@linearbits/shared/ui/focusable';
import { cn } from '@/lib/utils/cn';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import {
  beginPick,
  linesTracked,
  patchPrefs,
  restartSession,
  setFlowMode,
  setPeek,
  setPracticeOpen,
  startSessionAt,
  startSessionAtLine,
  useTypeAlongPrefs,
  useTypeAlongSessionSelector,
} from '@/store/typealong/typeAlongSession';
import { nextNewLine } from '@/store/typealong/typeAlongPractice';
import type { TypeAlongPrefs } from '@/store/typealong/typeAlongStats';
import { sectionize } from '@linearbits/typealong/typeAlongSections';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { scrollToSection } from './typeAlongScroll';
import { isImeComposing, shortcutHint } from '@/lib/utils/keyboard';
import { useProCodeInsights } from '@/surfaces/learning/learn/premium/useProCodeInsights';
import { useMemoryRoomNotes } from './useMemoryRoomNotes';

interface Cmd {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

const BOOL_TOGGLES: { field: keyof TypeAlongPrefs; label: string }[] = [
  { field: 'zen', label: 'Zen focus' },
  { field: 'blind', label: 'Blind recall' },
  { field: 'explain', label: 'Line explanations' },
  { field: 'sectionNotes', label: 'In-code notes' },
  { field: 'lineNumbers', label: 'Line numbers' },
  { field: 'minimap', label: 'Section minimap' },
  { field: 'contrastBoost', label: 'High contrast' },
  { field: 'stillMode', label: 'Still (no motion)' },
  { field: 'weakKeys', label: 'Weak-key coach' },
  { field: 'shapeMap', label: 'Algorithm shape map' },
  { field: 'liveGraph', label: 'Live WPM graph' },
  { field: 'pbProjection', label: 'On-pace pill' },
  { field: 'sectionFx', label: 'Section bloom' },
  { field: 'confidenceRibbon', label: 'Clean-lines streak' },
  { field: 'consistency', label: 'Consistency dial' },
  { field: 'safetyNet', label: 'Safety net' },
];
// `sectionNotes` locks apart from these: the same pref shows memory room cues,
// which stay open to everyone, so it locks only where this source has none.
const PRO_INSIGHT_TOGGLES = new Set<keyof TypeAlongPrefs>(['explain', 'shapeMap', 'minimap']);

export function TypeAlongCommandPalette({ sessionId }: { sessionId: string }) {
  // Primitive slices only: the palette stays mounted while closed, and a whole
  // session read rebuilt every command on every keystroke of the run.
  const hasSession = useTypeAlongSessionSelector(sessionId, (s) => s !== null);
  const source = useTypeAlongSessionSelector(sessionId, (s) => s?.state.source);
  const noteItemId = useTypeAlongSessionSelector(
    sessionId,
    (s) => s?.inputs.curriculumItemId ?? s?.inputs.itemId,
  );
  const tracked = useTypeAlongSessionSelector(sessionId, (s) => (s ? linesTracked(s) : false));
  const resumeLine = useTypeAlongSessionSelector(sessionId, (s) => s?.practice?.resumeLine ?? null);
  const newLine = useTypeAlongSessionSelector(sessionId, (s) =>
    s?.practice ? nextNewLine(s.practice, s.lineTypeable) : null,
  );
  const runtime = useAppRuntime();
  const prefs = useTypeAlongPrefs();
  const { allowed: codeInsightsAllowed, planName, requestAccess } = useProCodeInsights();
  const memoryNotes = useMemoryRoomNotes(noteItemId, source, !codeInsightsAllowed);
  const notesLocked = !codeInsightsAllowed && memoryNotes?.size === 0;
  const [open, setOpen] = useState(false);
  useBodyScrollLock(open);
  const [query, setQuery] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Element focused before the palette opened, to restore focus on close.
  const returnFocusRef = useRef<Element | null>(null);

  const sections = useMemo(() => (source !== undefined ? sectionize(source) : []), [source]);

  // ⌘K / Ctrl-K opens the drill palette — but ONLY while focus is inside the
  // type-along canvas, so it doesn't hijack the app's own global ⌘K palette when
  // you're elsewhere. We run in the capture phase and stop propagation so the
  // app palette never also opens on top of ours.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K'))) return;
      const active = document.activeElement as Element | null;
      const inDrill = open || !!active?.closest?.('.tal-canvas');
      if (!inDrill) return; // let the app's global palette handle it
      e.preventDefault();
      e.stopImmediatePropagation();
      setOpen((o) => !o);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open]);

  // When the palette opens: reset the filter, remember what was focused (so we can
  // restore it on close — critical for keyboard users), and focus the search box.
  // Containment is enforced by the Tab trap in onKeyDown + aria-modal on the
  // dialog; focus is returned to the trigger when the palette closes.
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSel(0);
    returnFocusRef.current = document.activeElement;
    const id = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(id);
      (returnFocusRef.current as HTMLElement | null)?.focus?.();
    };
  }, [open]);

  const commands = useMemo<Cmd[]>(() => {
    if (!hasSession) return [];
    const close = () => setOpen(false);
    const list: Cmd[] = [];

    list.push({
      id: 'restart',
      label: 'Restart run',
      run: () => (restartSession(sessionId), close()),
    });
    list.push({
      id: 'start-top',
      label: 'Start from the top',
      run: () => (startSessionAt(sessionId, null), close()),
    });
    if (tracked) {
      list.push({
        id: 'pick-lines',
        label: 'Start at a line…',
        hint: shortcutHint('G'),
        run: () => (beginPick(sessionId), close()),
      });
    }
    if (resumeLine != null && resumeLine > 0) {
      list.push({
        id: 'resume',
        label: `Resume at line ${resumeLine + 1}`,
        run: () => (startSessionAtLine(sessionId, resumeLine), close()),
      });
    }
    if (newLine != null && newLine > 0) {
      list.push({
        id: 'next-new',
        label: `Start at the first line you have not typed (line ${newLine + 1})`,
        run: () => (startSessionAtLine(sessionId, newLine), close()),
      });
    }
    list.push({
      id: 'practice',
      label: 'Practice record and where to start',
      run: () => (setPracticeOpen(sessionId, true), close()),
    });
    list.push({
      id: 'flow-continuous',
      label: 'Flow: type the whole solution',
      run: () => (setFlowMode(sessionId, 'continuous'), close()),
    });
    list.push({
      id: 'flow-stepped',
      label: 'Flow: type one section at a time',
      run: () => (setFlowMode(sessionId, 'stepped'), close()),
    });
    if (prefs.blind) {
      list.push({
        id: 'peek',
        label: 'Peek — reveal the code briefly',
        run: () => (setPeek(sessionId, true), close()),
      });
    }

    // Cycle Focus spotlight through off → line → +context.
    list.push({
      id: 'spotlight',
      label: `Focus spotlight: ${['off', 'line', '+ context'][prefs.focusSpotlight]}`,
      hint: 'cycle',
      run: () => {
        patchPrefs({ focusSpotlight: ((prefs.focusSpotlight + 1) % 3) as 0 | 1 | 2 });
        close();
      },
    });

    for (const t of BOOL_TOGGLES) {
      const locked =
        t.field === 'sectionNotes'
          ? notesLocked
          : PRO_INSIGHT_TOGGLES.has(t.field) && !codeInsightsAllowed;
      const on = prefs[t.field] === true;
      list.push({
        id: `toggle-${t.field}`,
        label: locked ? `${t.label} with ${planName}` : `${on ? 'Disable' : 'Enable'} ${t.label}`,
        run: () => {
          if (locked) {
            requestAccess();
            close();
            return;
          }
          patchPrefs({ [t.field]: !on } as Partial<TypeAlongPrefs>);
          close();
        },
      });
    }

    // Jump to a section by name.
    if (!codeInsightsAllowed && sections.length > 0) {
      list.push({
        id: 'jump-pro',
        label: `Jump to a code section with ${planName}`,
        hint: planName,
        run: () => {
          requestAccess();
          close();
        },
      });
    }
    if (codeInsightsAllowed) {
      sections.forEach((sec, si) => {
        list.push({
          id: `jump-${si}`,
          label: `Go to: ${sec.title}`,
          hint: 'section',
          run: () => (scrollToSection(runtime, sessionId, si), close()),
        });
        // Section lines are the reference's only when it is typed whole.
        if (tracked) {
          list.push({
            id: `drill-${si}`,
            label: `Drill: ${sec.title}`,
            hint: `lines ${sec.startLine + 1}–${sec.endLine + 1}`,
            run: () => (
              startSessionAt(sessionId, { from: sec.startLine, to: sec.endLine }),
              close()
            ),
          });
        }
      });
    }

    return list;
  }, [
    runtime,
    tracked,
    resumeLine,
    newLine,
    codeInsightsAllowed,
    notesLocked,
    planName,
    requestAccess,
    hasSession,
    sessionId,
    prefs,
    sections,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => c.label.toLowerCase().includes(q));
  }, [commands, query]);

  // Keep the selection in range as the filter narrows.
  useEffect(() => {
    setSel((s) => Math.min(s, Math.max(0, filtered.length - 1)));
  }, [filtered.length]);

  const activeSel = Math.min(sel, Math.max(0, filtered.length - 1));

  useEffect(() => {
    if (!open || !hasSession || filtered.length === 0) return;
    const frame = requestAnimationFrame(() => {
      listRef.current
        ?.querySelector<HTMLElement>(`#tal-cmdk-opt-${activeSel}`)
        ?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeSel, filtered.length, open, hasSession]);

  if (!open || !hasSession) return null;

  const runSel = () => filtered[activeSel]?.run();

  const activeOptionId = filtered.length ? `tal-cmdk-opt-${activeSel}` : undefined;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === 'Enter' && !isImeComposing(e)) {
      e.preventDefault();
      runSel();
    } else if (e.key === 'Tab') {
      // Focus trap: keep Tab / Shift-Tab inside the panel so the modal never
      // hands focus to the (visually hidden) app behind the scrim — also from
      // focus resting on the panel itself or a `tabindex="-1"` row.
      const panel = panelRef.current;
      if (!panel) return;
      const target = tabWrapTarget(listFocusables(panel), document.activeElement, e.shiftKey);
      if (target) {
        e.preventDefault();
        target.focus();
      }
    }
  };

  return (
    <div
      className="tal-cmdk"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="tal-cmdk__panel" ref={panelRef} onKeyDown={onKeyDown}>
        <div className="tal-cmdk__search">
          <SearchIcon className="h-4 w-4 text-ink3" aria-hidden />
          <input
            ref={inputRef}
            className="tal-cmdk__input"
            placeholder="Type a command or section…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSel(0);
            }}
            aria-label="Command search"
            role="combobox"
            aria-expanded
            aria-controls="tal-cmdk-list"
            aria-activedescendant={activeOptionId}
          />
          <kbd className="tal-cmdk__kbd">esc</kbd>
        </div>
        <div
          className="tal-cmdk__list"
          id="tal-cmdk-list"
          ref={listRef}
          role="listbox"
          aria-label="Commands"
        >
          {filtered.length === 0 ? (
            <div className="tal-cmdk__empty">No matching command.</div>
          ) : (
            filtered.map((c, i) => (
              <button
                tabIndex={0}
                key={c.id}
                id={`tal-cmdk-opt-${i}`}
                type="button"
                role="option"
                aria-selected={i === activeSel}
                className={cn('tal-cmdk__opt', i === activeSel && 'tal-cmdk__opt--sel')}
                onMouseEnter={() => setSel(i)}
                onClick={c.run}
              >
                <span className="tal-cmdk__opt-label">{c.label}</span>
                {c.hint && <span className="tal-cmdk__opt-hint">{c.hint}</span>}
                {i === activeSel && (
                  <CornerDownLeftIcon className="h-3 w-3 text-ink3" aria-hidden />
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
