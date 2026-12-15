/**
 * What the hover previews show: a tool's live output, every tool at a glance,
 * the slides a presentation would run, or the Markdown an export would write.
 * Read-only views over state the board already has.
 */
import {
  TOOLKIT_CATALOG,
  TOOLKIT_COPY,
  TOOLKIT_SHARING_COPY,
  toolkitTool,
  type ToolkitToolId,
} from '../toolkit/toolkitCatalog';
import { summarizeTool } from '../toolkit/toolkitSummary';
import { useToolkitStoreOptional } from '../toolkit/toolkitStore';
import { useNow } from '../toolkit/useNow';
import type { IdeaNote } from './ideaBoardDocument';
import type { PresentationSlide } from './ideaBoardPresentation';
import { useRailSnapshot } from './railSnapshot';

/** A preview is mounted only while it shows; it ticks only while a timer counts down in it. */
function timerRunning(states: Record<string, unknown> | undefined): boolean {
  return Boolean((states?.timer as { running?: boolean } | undefined)?.running);
}

function ToolIcon({ tool }: { tool: ToolkitToolId }) {
  const config = toolkitTool(tool);
  if (!config) return null;
  const Icon = config.icon;
  return (
    <span
      className="hover-peek__tool-icon"
      style={{
        background: `color-mix(in srgb, ${config.accent} 16%, transparent)`,
        color: config.accent,
      }}
    >
      <Icon size={13} aria-hidden="true" />
    </span>
  );
}

/** One tool's current output. */
export function ToolStatusPeek({ tool }: { tool: ToolkitToolId }) {
  const store = useToolkitStoreOptional();
  const now = useNow(tool === 'timer' && timerRunning(store?.states), 1000);
  const config = toolkitTool(tool);
  const onBoard = useRailSnapshot().tools;
  const summary = store ? summarizeTool(tool, store.states, now) : null;
  return (
    <>
      <p className="hover-peek__headline">{summary?.headline ?? config?.title}</p>
      {summary ? (
        <ul className="hover-peek__list">
          {summary.details.map((line) => (
            <li key={line}>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      ) : (
        <span className="hover-peek__foot">{config?.description}</span>
      )}
      <span className="hover-peek__foot">
        {config?.shared === 'private' ? (
          TOOLKIT_SHARING_COPY.private
        ) : store?.room.live ? (
          <>
            <span className="hover-peek__dot" aria-hidden="true" />
            Live · {store.room.peers.length} in session
          </>
        ) : (
          TOOLKIT_COPY.solo
        )}
        {onBoard.has(tool) ? ' · pinned to the rail' : ''}
      </span>
    </>
  );
}

/** Every tool with what it is doing now. */
export function ToolsOverviewPeek() {
  const store = useToolkitStoreOptional();
  const now = useNow(timerRunning(store?.states), 1000);
  const onBoard = useRailSnapshot().tools;
  // Every tool; the scorecard and question bank show their eyebrow (no session state).
  const tools = TOOLKIT_CATALOG;
  return (
    <>
      <ul className="hover-peek__tools">
        {tools.map((tool) => {
          const summary = store ? summarizeTool(tool.id, store.states, now) : null;
          return (
            <li key={tool.id} className="hover-peek__tool">
              <ToolIcon tool={tool.id} />
              <strong>
                {summary?.active ? <span className="hover-peek__dot" aria-hidden="true" /> : null}
                {tool.title}
                {onBoard.has(tool.id) ? <em className="hover-peek__badge">pinned</em> : null}
              </strong>
              <span>{summary?.headline ?? tool.eyebrow}</span>
            </li>
          );
        })}
      </ul>
      <span className="hover-peek__foot">
        {store?.room.live
          ? [
              'Live session',
              store.room.roomCode,
              '·',
              `${store.room.peers.length} ${store.room.peers.length === 1 ? 'person' : 'people'}`,
            ]
              .filter(Boolean)
              .join(' ')
          : 'Pin any of them to the rail on the board’s right edge — or open one in Tools'}
      </span>
    </>
  );
}

export function SlidesPeek({ slides }: { slides: readonly PresentationSlide[] }) {
  if (!slides.length)
    return <p className="hover-peek__headline">Add cards or sections to present</p>;
  return (
    <>
      <p className="hover-peek__headline">
        {slides.length} {slides.length === 1 ? 'slide' : 'slides'}
      </p>
      <ul className="hover-peek__list">
        {slides.slice(0, 7).map((slide, index) => (
          <li key={slide.id}>
            <span className="hover-peek__num">{index + 1}</span>
            <span>{slide.title}</span>
            <small>{slide.kind === 'overview' ? 'all' : slide.count}</small>
          </li>
        ))}
        {slides.length > 7 ? (
          <li>
            <span className="hover-peek__num" />
            <span>…and {slides.length - 7} more</span>
          </li>
        ) : null}
      </ul>
      <span className="hover-peek__foot">
        <kbd>⇧</kbd>
        <kbd>P</kbd> starts · <kbd>→</kbd> next · <kbd>B</kbd> blank · <kbd>Esc</kbd> end
      </span>
    </>
  );
}

export function MarkdownPeek({ markdown }: { markdown: string }) {
  const lines = markdown.split('\n');
  return (
    <>
      <pre className="hover-peek__code">{lines.slice(0, 14).join('\n')}</pre>
      <span className="hover-peek__foot">
        {lines.length} {lines.length === 1 ? 'line' : 'lines'} of Markdown · or a PNG of the whole
        board
      </span>
    </>
  );
}

export function CardListPeek({
  headline,
  notes,
  empty,
  foot,
  kindLabel = (kind) => kind,
}: {
  headline: string;
  notes: readonly IdeaNote[];
  empty: string;
  foot?: string;
  /** The reader's name for a card kind ("Interview tool", not "interview"). */
  kindLabel?: (kind: IdeaNote['kind']) => string;
}) {
  return (
    <>
      <p className="hover-peek__headline">{headline}</p>
      {notes.length ? (
        <ul className="hover-peek__list">
          {notes.slice(0, 6).map((note) => (
            <li key={note.id}>
              <span>{note.title.trim() || 'Untitled card'}</span>
              <small>{kindLabel(note.kind)}</small>
            </li>
          ))}
        </ul>
      ) : (
        <span className="hover-peek__foot">{empty}</span>
      )}
      {foot ? <span className="hover-peek__foot">{foot}</span> : null}
    </>
  );
}
