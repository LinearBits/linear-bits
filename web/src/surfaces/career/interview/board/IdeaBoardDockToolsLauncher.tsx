import { useState, type CSSProperties } from 'react';
import { PinIcon, PinOffIcon, SearchIcon } from 'lucide-react';
import { TOOLKIT_SECTIONS, toolkitTool, type ToolkitToolId } from '../toolkit/toolkitCatalog';

/**
 * Native categorized Session Tools launcher rendered inside the dock's Tools
 * tab whenever no active tool panel is open — replaces a blank empty state.
 */
export function BoardDockToolsLauncher({
  personalPins,
  sharedPins,
  hiddenTools,
  onOpenTool,
  onTogglePin,
}: {
  personalPins: readonly ToolkitToolId[];
  sharedPins: readonly ToolkitToolId[];
  hiddenTools: ReadonlySet<string>;
  onOpenTool: (tool: ToolkitToolId) => void;
  onTogglePin: (tool: ToolkitToolId) => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  return (
    <div className="idea-dock-pane">
      <div className="idea-dock-search">
        <SearchIcon size={13} aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search session tools…"
          aria-label="Search session tools"
        />
      </div>

      {TOOLKIT_SECTIONS.map((section) => {
        const tools = section.tools
          .filter((id) => !hiddenTools.has(id))
          .map((id) => toolkitTool(id))
          .filter((tool): tool is NonNullable<typeof tool> => {
            if (!tool) return false;
            if (!q) return true;
            return (
              tool.title.toLowerCase().includes(q) ||
              tool.description.toLowerCase().includes(q) ||
              section.title.toLowerCase().includes(q)
            );
          });
        if (!tools.length) return null;
        return (
          <div key={section.id} className="idea-dock-section">
            <span className="idea-dock-label">{section.title}</span>
            <div className="idea-dock-tool-list">
              {tools.map((tool) => {
                const Icon = tool.icon;
                const isPersonal = personalPins.includes(tool.id);
                const isShared = sharedPins.includes(tool.id);
                return (
                  <div
                    key={tool.id}
                    className="idea-dock-tool-row"
                    style={{ ['--tool-accent' as string]: tool.accent } as CSSProperties}
                  >
                    <button
                      tabIndex={0}
                      type="button"
                      className="idea-dock-tool-row__open"
                      onClick={() => onOpenTool(tool.id)}
                    >
                      <span className="idea-dock-tool-row__art" aria-hidden>
                        <Icon size={15} />
                      </span>
                      <span className="idea-dock-tool-row__meta">
                        <strong>{tool.title}</strong>
                        <small>{tool.eyebrow}</small>
                      </span>
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      className="idea-dock-tool-row__pin"
                      aria-label={
                        isShared
                          ? `${tool.title} pinned for everyone`
                          : isPersonal
                            ? `Unpin ${tool.title}`
                            : `Pin ${tool.title}`
                      }
                      aria-pressed={isPersonal || isShared}
                      disabled={isShared && !isPersonal}
                      title={isShared ? 'Pinned for everyone' : isPersonal ? 'Unpin' : 'Pin'}
                      onClick={() => onTogglePin(tool.id)}
                    >
                      {isPersonal ? (
                        <PinOffIcon size={13} aria-hidden />
                      ) : (
                        <PinIcon size={13} aria-hidden />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
