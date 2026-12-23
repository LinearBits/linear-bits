import {
  ActivityIcon,
  ContrastIcon,
  DownloadIcon,
  GaugeIcon,
  InfoIcon,
  SettingsIcon,
  SparklesIcon,
  SunIcon,
  MoonIcon,
  ExternalLinkIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useToast } from '@/shell/ToastProvider';
import { useWorkspaceAppearance, useWorkspaceChrome } from '@/store/workspace';
import { chromeText } from '@/shell/chromeUi';
import { colorBlindPaletteStateTitle } from '@/lib/chrome/appearanceLabels';
import { SECTION_MAX } from '@/shell/SidebarShell';
import { useCanvasStatic, useCanvasFrame } from '../CanvasContext';
import { ReplayContentSlot } from '@/components/shared/surfaceSlots';
import { HudBtn } from '../ui/CanvasTools';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import { SectionBadge } from './WidgetSection';
import type { CanvasWidget } from '@/lib/canvas/widgetTypes';

/** `n / total` step badge shared by the Replay section. */
function ReplayBadge() {
  const { frames, player } = useCanvasFrame();
  return (
    <SectionBadge>{frames.length ? `${player.index + 1} / ${frames.length}` : '0'}</SectionBadge>
  );
}

function ReplayBody() {
  return (
    <div className="canvas-widget-body canvas-widget-body--replay px-[var(--hpad)]">
      <ReplayContentSlot columns={2} />
    </div>
  );
}

/** Resolves false when there is no canvas to capture or the capture failed. */
export async function exportCanvasPng(filename: string): Promise<boolean> {
  const el = document.querySelector('.react-flow') as HTMLElement | null;
  if (!el) return false;
  const bgColor =
    getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#ffffff';
  try {
    const { toPng } = await import('html-to-image');
    const dataUrl = await toPng(el, {
      backgroundColor: bgColor,
      pixelRatio: 2,
      filter: (n) => !(n instanceof HTMLElement && n.classList.contains('react-flow__panel')),
    });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${filename || 'linear-pad'}.png`;
    a.click();
    return true;
  } catch {
    return false;
  }
}

function AppearanceBody() {
  const { theme, setTheme, density, cycleDensity, palette, setPalette } = useWorkspaceAppearance();
  const { item } = useCanvasStatic();
  const { push: pushToast } = useToast();
  const exportPng = () => {
    void exportCanvasPng(item.id).then((ok) => {
      if (!ok) pushToast("Couldn't export the canvas as PNG.", 'bad');
    });
  };
  return (
    <div className="canvas-widget-body canvas-widget-body--appearance flex flex-wrap gap-0.5 px-[var(--hpad)]">
      <HudBtn
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      >
        {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
      </HudBtn>
      <HudBtn onClick={cycleDensity} title={`Density: ${density}`} active={density === 'ultra'}>
        <GaugeIcon />
      </HudBtn>
      <HudBtn
        onClick={() => setPalette(palette === 'cb' ? 'default' : 'cb')}
        title={colorBlindPaletteStateTitle(palette === 'cb')}
        active={palette === 'cb'}
      >
        <ContrastIcon />
      </HudBtn>
      <HudBtn onClick={exportPng} title="Export canvas as PNG">
        <DownloadIcon />
      </HudBtn>
    </div>
  );
}

function AboutBody() {
  const { item } = useCanvasStatic();
  const { setSettingsOpen } = useWorkspaceChrome();
  return (
    <div
      className={cn(
        'canvas-widget-body canvas-widget-body--about flex flex-col gap-1.5 px-[var(--hpad)] leading-snug text-ink2',
        chromeText.sm,
      )}
    >
      <p className={cn('canvas-widget-about__title font-medium text-ink', chromeText.sm)}>
        {item.title}
      </p>
      {item.summary && (
        <p className={cn('canvas-widget-about__summary text-ink3', chromeText.sm)}>
          {item.summary}
        </p>
      )}
      <button
        tabIndex={0}
        type="button"
        onClick={() => setSettingsOpen(true)}
        className={cn(
          `inline-flex items-center gap-1 border border-edge px-1.5 py-1 text-ink2 transition-colors hover:border-accent hover:text-accent ${RADIUS_CTRL}`,
          'canvas-widget-about__settings',
          chromeText.sm,
        )}
      >
        <SettingsIcon className="h-2.5 w-2.5" />
        Settings
      </button>
      <div
        className={cn(
          'canvas-widget-about__tips flex flex-col gap-0.5',
          chromeText.sm,
          'text-ink3',
        )}
      >
        <span>· Drag a panel by its header; resize from its edges.</span>
        <span>· Shift-drag to box-select; Delete removes the selection.</span>
        <span>· Trash a panel; re-add it from the left sidebar.</span>
        <span>· Click the ✕ on an edge to cut it.</span>
        <span>· ←/→ step, space plays; toggle snap-to-grid in the Canvas tab.</span>
      </div>
      {item.source && (
        <a
          href={item.source.url}
          target="_blank"
          rel="noreferrer"
          className={cn(
            'inline-flex items-center gap-1 text-accent hover:underline',
            'canvas-widget-about__source',
            chromeText.sm,
          )}
        >
          {item.source.label}
          <ExternalLinkIcon className="h-3 w-3" />
        </a>
      )}
    </div>
  );
}

/** The stock sidebar sections, now expressed as registered widgets. */
export const BUILTIN_WIDGETS: CanvasWidget[] = [
  {
    id: 'replay',
    title: 'Replay',
    icon: <ActivityIcon className="h-3 w-3" />,
    tab: 'analysis',
    order: 10,
    Body: ReplayBody,
    Badge: ReplayBadge,
    maxHeightClass: SECTION_MAX.replay,
  },
  {
    id: 'appearance',
    title: 'Appearance',
    icon: <SparklesIcon className="h-3 w-3" />,
    tab: 'more',
    order: 10,
    Body: AppearanceBody,
    maxHeightClass: SECTION_MAX.appearance,
  },
  {
    id: 'about',
    title: 'About',
    icon: <InfoIcon className="h-3 w-3" />,
    tab: 'more',
    order: 20,
    Body: AboutBody,
    maxHeightClass: SECTION_MAX.about,
  },
];
