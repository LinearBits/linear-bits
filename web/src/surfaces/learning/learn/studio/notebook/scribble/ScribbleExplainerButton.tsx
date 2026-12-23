import '@/surfaces/learning/learn/orbit/orbit.css';

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type LazyExoticComponent,
} from 'react';
import { Tooltip } from '@linearbits/design/components';
import type { Item } from '@/content/types';
import { closeOverlay, openOverlay, useOverlayClaim } from '@/lib/navigation/overlayRoute';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { registerContentAudienceCacheClearer } from '@/platform/api/contentBodyCache';
import { cn } from '@/lib/utils/cn';
import { useAuthOptional } from '@/platform/session/authContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import {
  useCatalogItemAccess,
  useCatalogItemVerdict,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  mergeCatalogItemAccess,
  usePracticeAccess,
} from '@/surfaces/learning/learn/premium/practiceAccess';
import { PRO_LOCK_HOST, ProLockBadge } from '@linearbits/design/components/ProLockBadge';
import { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';
import { useToast } from '@/shell/ToastProvider';
import {
  hasScribbleExplainer,
  loadScribbleExplainer,
  ScribbleLockedError,
} from './scribbleExplainers';
import type { ScribbleExplainer } from './ScribbleStepLayout';

interface ScribbleExplainerButtonCache {
  dialogChunk: Promise<typeof import('./ScribbleExplainerDialog')> | null;
  hosts: Map<string, LazyExoticComponent<ComponentType<HostProps>>>;
}

const SCRIBBLE_BUTTON_TOKEN = createRuntimeToken<ScribbleExplainerButtonCache>(
  'learning/scribble-explainer-button-cache',
);

function buttonCacheOf(runtime: AppRuntime): ScribbleExplainerButtonCache {
  return runtime.get(SCRIBBLE_BUTTON_TOKEN, (rt) => {
    const cache: ScribbleExplainerButtonCache = {
      dialogChunk: null,
      hosts: new Map<string, LazyExoticComponent<ComponentType<HostProps>>>(),
    };
    const clear = () => cache.hosts.clear();
    // Each host holds the explainer its first viewer was served.
    registerContentAudienceCacheClearer(clear, rt);
    rt.onAccountReset(clear);
    return cache;
  });
}

function loadDialog(cache: ScribbleExplainerButtonCache) {
  if (cache.dialogChunk) return cache.dialogChunk;
  const chunk = import('./ScribbleExplainerDialog');
  cache.dialogChunk = chunk;
  // A failed chunk is forgotten, so the next open retries it.
  chunk.catch(() => {
    if (cache.dialogChunk === chunk) cache.dialogChunk = null;
  });
  return chunk;
}

type HostProps = {
  onClose: () => void;
  onFailed: (locked: boolean) => void;
  /** Another solution's explainer could not load; `locked` when the API withheld it. */
  onMethodFailed: (locked: boolean) => void;
};

type DialogModule = typeof import('./ScribbleExplainerDialog');

/**
 * The dialog, opened on the reference explainer. Picking another solution
 * loads its explainer and swaps it in; only the latest pick lands.
 */
function methodsHost(
  Dialog: DialogModule['ScribbleExplainerDialog'],
  reference: ScribbleExplainer,
  runtime: AppRuntime,
) {
  return function DoodlesHost({ onClose, onMethodFailed }: HostProps) {
    const [shown, setShown] = useState(reference);
    const [pending, setPending] = useState<string | null>(null);
    const latest = useRef<string | null>(null);
    const pick = useCallback(
      (method: string | undefined) => {
        const key = method ?? '';
        latest.current = key;
        setPending(key);
        loadScribbleExplainer(reference.itemId, method, runtime).then(
          (next) => {
            if (latest.current !== key) return;
            setPending(null);
            setShown(next);
          },
          (error: unknown) => {
            if (latest.current !== key) return;
            setPending(null);
            onMethodFailed(error instanceof ScribbleLockedError);
          },
        );
      },
      [onMethodFailed],
    );
    return (
      <Dialog
        explainer={shown}
        methods={reference.methods}
        pendingMethod={pending}
        onMethod={pick}
        onClose={onClose}
      />
    );
  };
}

/** Stands in for a dialog that could not load: hands the failure to the button once. */
function failedHost(locked: boolean) {
  return function FailedDoodles({ onFailed }: HostProps) {
    useEffect(() => onFailed(locked), [onFailed]);
    return null;
  };
}

function dialogFor(cache: ScribbleExplainerButtonCache, itemId: string, runtime: AppRuntime) {
  let host = cache.hosts.get(itemId);
  if (!host) {
    host = lazy<ComponentType<HostProps>>(() =>
      Promise.all([loadDialog(cache), loadScribbleExplainer(itemId, undefined, runtime)]).then(
        ([m, explainer]) => ({
          default: methodsHost(m.ScribbleExplainerDialog, explainer, runtime),
        }),
        (error: unknown) => {
          // React.lazy keeps its first answer for good; drop the host so a
          // reopen — after a sign-in, an upgrade, or the network coming back —
          // asks again.
          cache.hosts.delete(itemId);
          return { default: failedHost(error instanceof ScribbleLockedError) };
        },
      ),
    );
    cache.hosts.set(itemId, host);
  }
  return host;
}

function warm(cache: ScribbleExplainerButtonCache, itemId: string, runtime: AppRuntime) {
  void loadDialog(cache);
  void loadScribbleExplainer(itemId, undefined, runtime);
}

const GLYPH: CSSProperties = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

/** A pencil drawing a loop-de-loop. */
function ScribbleGlyph() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <path
        d="M2.8 17.6c2.3-3.4 3.6-6.3 5.4-6.2 2 .1-.8 5.4 1.3 5.5 2 .1 2.6-4.1 4.5-4.1 1.5 0 .7 3.2 2.2 3.4"
        style={GLYPH}
      />
      <path d="M15.2 9.6 19.9 4.9a1.7 1.7 0 0 1 2.4 2.4l-4.7 4.7-3.1.7z" style={GLYPH} />
    </svg>
  );
}

/**
 * Masthead trigger for a problem's doodle explainer, beside Similar. Renders
 * nothing for problems without one. Open state is `?scribble={itemId}`, so a
 * refresh reopens it and Back closes it. The notebook masthead styles the
 * pencil chip itself; `tool` wears the Orbit/Similar plate for the other
 * mastheads, with an optional visible caption. The explainer comes from the
 * API, which serves it only to viewers who may see the solution; for anyone
 * else the click closes again and opens the standard sign-in or Pro prompt.
 */
export function ScribbleExplainerButton({
  item,
  variant = 'notebook',
  caption,
  className,
}: Readonly<{ item: Item; variant?: 'notebook' | 'tool'; caption?: string; className?: string }>) {
  const runtime = useAppRuntime();
  const cache = buttonCacheOf(runtime);
  const doodlesOn = useFeatureFlag('scribble_explainers');
  const available = doodlesOn && hasScribbleExplainer(item.id);
  const open = useOverlayClaim('scribble', available ? item.id : null);
  const close = useCallback(() => closeOverlay('scribble'), []);
  const verdictFor = useCatalogItemVerdict();
  // Same read as the Animate chip beside it, so the two locks always agree.
  const access = mergeCatalogItemAccess(usePracticeAccess(), useCatalogItemAccess(item.id));
  const locked = access.state === 'locked';
  const { promptLockedAccess } = useLockedAccessPrompt();
  const auth = useAuthOptional();
  const signedIn = !!auth?.profile && !auth.isAnonymous;
  const toast = useToast();
  const failed = useCallback(
    (locked: boolean) => {
      closeOverlay('scribble');
      if (!locked) {
        toast.push("Couldn't load the doodles. Try again in a moment.", 'error');
        return;
      }
      promptLockedAccess({
        reason: verdictFor(item.id).reason ?? 'plan',
        feature: 'the doodle explainer',
        source: 'locked-doodles',
      });
    },
    [item.id, promptLockedAccess, toast, verdictFor],
  );
  // Alternate solutions are a Pro benefit: a withheld one asks a guest to sign
  // in and a member to upgrade, whatever the problem's own verdict says.
  const methodFailed = useCallback(
    (locked: boolean) => {
      if (!locked) {
        toast.push("Couldn't load that way's doodles. Try again in a moment.", 'error');
        return;
      }
      closeOverlay('scribble');
      promptLockedAccess({
        reason: signedIn ? 'plan' : 'sign-in',
        feature: 'the doodles for every way to solve it',
        source: 'locked-doodle-methods',
      });
    },
    [promptLockedAccess, signedIn, toast],
  );
  if (!available) return null;
  const Dialog = dialogFor(cache, item.id, runtime);

  return (
    <>
      <Tooltip label="Explain it with doodles" side="bottom" className="shrink-0" disabled={open}>
        <button
          tabIndex={0}
          type="button"
          className={
            variant === 'tool'
              ? cn(
                  'orb-tool',
                  'orb-tool--chip',
                  caption && 'orb-tool--label',
                  open && 'orb-tool--on',
                  locked && PRO_LOCK_HOST,
                  className,
                )
              : cn('sx-trigger', open && 'sx-trigger--on', locked && PRO_LOCK_HOST, className)
          }
          aria-label={
            locked
              ? `Doodle explainer for ${item.title} — locked`
              : `Doodle explainer for ${item.title}`
          }
          data-doodles-locked={locked ? '' : undefined}
          aria-haspopup="dialog"
          aria-expanded={open}
          data-testid="problem-scribble-trigger"
          onPointerEnter={() => warm(cache, item.id, runtime)}
          onFocus={() => warm(cache, item.id, runtime)}
          onClick={(event) => {
            event.stopPropagation();
            // The API withholds a locked problem's explainer: ask first rather
            // than open a dialog that can only fail into the same prompt.
            if (access.state === 'locked') {
              promptLockedAccess({
                reason: access.reason,
                feature: 'the doodle explainer',
                source: 'locked-doodles',
              });
              return;
            }
            warm(cache, item.id, runtime);
            openOverlay('scribble', item.id);
          }}
        >
          <ScribbleGlyph />
          {locked ? <ProLockBadge /> : null}
          {caption ? <span className="orb-tool__caption">{caption}</span> : null}
        </button>
      </Tooltip>
      {open ? (
        <Suspense fallback={null}>
          <Dialog onClose={close} onFailed={failed} onMethodFailed={methodFailed} />
        </Suspense>
      ) : null}
    </>
  );
}
