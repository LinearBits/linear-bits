import { useMemo } from 'react';
import { BracesIcon, FunctionSquareIcon, MapIcon as MapIcon, ShapesIcon } from 'lucide-react';
import { codeStats, outlineSymbols, type OutlineSymbol } from './codeOutline';
import { ToolbarPopover } from '@/components/shared/ToolbarPopover';

function kindIcon(kind: OutlineSymbol['kind']) {
  if (kind === 'type' || kind === 'class') return <ShapesIcon aria-hidden />;
  if (kind === 'method') return <BracesIcon aria-hidden />;
  return <FunctionSquareIcon aria-hidden />;
}

/** Slice the code: symbol map with click-to-jump plus at-a-glance structure stats. */
export function OutlinePopover({
  code,
  lang,
  onJump,
}: {
  code: string;
  lang: string;
  onJump: (line: number) => void;
}) {
  return (
    <ToolbarPopover
      icon={<MapIcon aria-hidden />}
      label="Code outline"
      shortLabel="Outline"
      title="Outline · jump to a function"
      wide
    >
      {(close) => <OutlinePanel code={code} lang={lang} onJump={onJump} close={close} />}
    </ToolbarPopover>
  );
}

/**
 * Mounted only while the popover is open — `code` is the live draft, and parsing it
 * in the trigger re-ran the outline on every keystroke for a panel nobody could see.
 */
function OutlinePanel({
  code,
  lang,
  onJump,
  close,
}: {
  code: string;
  lang: string;
  onJump: (line: number) => void;
  close: () => void;
}) {
  const symbols = useMemo(() => outlineSymbols(code, lang), [code, lang]);
  const stats = useMemo(() => codeStats(code, lang, symbols), [code, lang, symbols]);

  return (
    <div className="tal-run__outline">
      <div className="tal-run__outline-stats" aria-label="Code stats">
        <span>
          <strong>{stats.codeLines}</strong> lines
        </span>
        <span>
          <strong>{stats.functions}</strong> funcs
        </span>
        <span>
          <strong>{stats.loops}</strong> loops
        </span>
        <span>
          <strong>{stats.branches}</strong> branches
        </span>
        <span>
          <strong>{stats.returns}</strong> returns
        </span>
      </div>
      {symbols.length === 0 ? (
        <p className="tal-run__outline-empty">No functions found yet.</p>
      ) : (
        <ul className="tal-run__outline-list">
          {symbols.map((symbol) => (
            <li key={`${symbol.name}-${symbol.line}`}>
              <button
                tabIndex={0}
                type="button"
                onClick={() => {
                  onJump(symbol.line);
                  close();
                }}
              >
                {kindIcon(symbol.kind)}
                <span>{symbol.name}</span>
                {symbol.detail ? <em>{symbol.detail}</em> : null}
                <code>L{symbol.line}</code>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
