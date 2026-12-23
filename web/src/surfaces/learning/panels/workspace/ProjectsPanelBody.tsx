import { useState } from 'react';
import { FolderOpenIcon, Trash2Icon } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import {
  useWorkspaceAppearance,
  useWorkspaceCanvasProject,
  useWorkspaceChrome,
  useWorkspaceNavigation,
  normalizeThemePreset,
} from '@/store/workspace';
import { useProjects, saveProject, deleteProject } from '@/store/persistence';
import type { ShareState } from '@/store/navigation';
import { buildMinimalProjectState, type ProjectState } from '@/store/project-state';
import { cn } from '@/lib/utils/cn';
import { CHROME_BTN } from '../../../../shell/chromeMetrics';

import {
  ShareUrlPopover,
  SaveProjectDialog,
  Btn,
  EmptyState,
  Field,
  nodeIconGlyph,
  Row,
  Section,
  TextInput,
  Pill,
  nodeText,
  nodeTextWrap,
  RADIUS_CTRL,
} from '@/surfaces/collaboration/canvas';
import { isImeComposing } from '@/lib/utils/keyboard';
/** Projects: save/load named workspace snapshots with full canvas state when available. */
export function ProjectsPanelBody() {
  const catalog = useLiveCatalog();
  const appearance = useWorkspaceAppearance();
  const chrome = useWorkspaceChrome();
  const navigation = useWorkspaceNavigation();
  const ws = { ...appearance, ...chrome, ...navigation };
  const canvasProject = useWorkspaceCanvasProject();
  const projects = useProjects();
  const [name, setName] = useState('');
  const names = Object.keys(projects).sort();

  const snapshot = (): ShareState => ({
    item: ws.activeItemId,
    mode: ws.mode,
    theme: ws.theme,
    palette: ws.palette,
    themePreset: ws.themePreset,
    dir: ws.dir,
  });

  // Read at click time: this panel does not re-render on canvas edits, so a
  // render-time snapshot would save or share a stale graph.
  const getProjectState = (): ProjectState =>
    canvasProject?.getProjectState() ?? buildMinimalProjectState(snapshot(), ws.mode, [], []);

  const apply = (s: ShareState) => {
    if (s.focus === 'canvas' || (s.mode === 'visualize' && !s.item)) {
      ws.enterCanvas();
    } else if (s.item && catalog.getItem(s.item)) {
      ws.openProblem(s.item);
      if (s.mode === 'play') ws.setMode('play');
      else if (s.mode === 'learn' || s.mode === 'practice' || s.mode === 'code')
        ws.setMode('learn');
    } else if (s.mode === 'visualize') {
      ws.enterCanvas();
    } else if (s.mode === 'learn' || s.mode === 'practice' || s.mode === 'code') {
      ws.setMode('learn');
    } else if (s.mode === 'play') {
      ws.setMode('play');
    }
    if (s.theme) ws.setTheme(s.theme === 'light' ? 'light' : 'dark');
    ws.setPalette(s.palette === 'cb' ? 'cb' : 'default');
    if (s.themePreset) ws.setThemePreset(normalizeThemePreset(s.themePreset));
    if (s.dir === 'TB' || s.dir === 'LR') ws.setDir(s.dir);
  };

  const save = () => {
    const n = name.trim();
    if (!n) return;
    saveProject(n, snapshot());
    setName('');
  };

  return (
    <div className="workspace-panel workspace-panel--projects nodrag flex flex-col gap-2.5">
      <div className="workspace-panel-actions flex flex-wrap items-center gap-2">
        <ShareUrlPopover getState={getProjectState} dense />
        <SaveProjectDialog getState={getProjectState} />
      </div>
      {/* This inline Save writes a `ShareState` (see `saveProject`), which has
          no room for canvas nodes — in ANY mode. The canvas-capable path is the
          Save dialog above, which is handed the full `projectState`. The hint
          used to promise a capture this control cannot perform. */}
      <Field
        label="New workspace"
        hint="Captures problem · mode · theme — use Save above to keep the canvas"
      >
        <div className="workspace-save-row flex gap-1.5">
          <TextInput
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !isImeComposing(e) && save()}
            placeholder="project name…"
            className="min-w-0 flex-1"
          />
          <Btn variant="good" size="sm" onClick={save} disabled={!name.trim()}>
            Save
          </Btn>
        </div>
      </Field>
      {names.length === 0 ? (
        <EmptyState
          icon={<FolderOpenIcon />}
          title="No saved workspaces"
          hint="Name the current setup and Save."
        />
      ) : (
        <Section title="Saved" right={<Pill>{names.length}</Pill>}>
          <div className="workspace-project-list flex flex-col">
            {names.map((n) => (
              <Row
                key={n}
                className="workspace-project-row justify-between gap-1.5 border-t border-edge py-1.5 first:border-t-0"
              >
                <span className={cn('min-w-0 flex-1 text-ink', nodeTextWrap, nodeText.sm)}>
                  {n}
                </span>
                <Btn
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    const project = projects[n];
                    if (project) apply(project);
                  }}
                >
                  Load
                </Btn>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => deleteProject(n)}
                  className={`nodrag grid ${CHROME_BTN} place-items-center text-ink3 transition-colors hover:bg-badbg hover:text-bad ${RADIUS_CTRL}`}
                  aria-label="delete project"
                >
                  <Trash2Icon className={nodeIconGlyph} />
                </button>
              </Row>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
