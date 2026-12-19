import { useCallback, useRef, useState } from 'react';
import { useToast } from '@/shell/ToastProvider';
import type { PlanPrintKind, PlanPrintSource } from './planPrint';
import { planPrintStatusDocument } from './planPrintHtml';
import { planPrintHostAllowsPopup, writePlanPrintDocument } from './planPrintDocument';
import { openPlanPrintPreview } from './planPrintPreview';

const PLACEHOLDER_HTML = planPrintStatusDocument({
  title: 'Preparing print pack',
  heading: 'Preparing your printable study pack',
  detail: 'Checking your plan, then laying out the pages.',
  busy: true,
});

const PREPARE_FAILED = "Couldn't prepare this print pack. Try again.";
const POPUP_BLOCKED = 'Allow pop-ups for LinearBits to open the printable pack.';

/** A print surface opened inside the user's gesture, waiting for its pack. */
export interface ReservedPlanPrint {
  print: (kind: PlanPrintKind, source: PlanPrintSource) => void;
  /** Closes the waiting surface when the print will not happen after all. */
  cancel: () => void;
}

/**
 * Print flow shared by the plan print menu and the run-complete ritual.
 *
 * Callers await an authorization round trip before filling the pack, so
 * `reserve` runs inside the click. A popup opened in that gesture is what
 * blockers allow; opening one after the await is what they refuse. When the
 * gesture itself is refused — Cursor's browser does this, and `window.open`
 * there still creates an empty tab — the same reservation is an in-page
 * preview with an HTML download, because calling `window.print()` here tears
 * that browser down.
 */
export function usePlanPrint(): {
  printing: PlanPrintKind | null;
  reserve: () => ReservedPlanPrint | null;
} {
  const { push } = useToast();
  const [printing, setPrinting] = useState<PlanPrintKind | null>(null);
  const activeTokenRef = useRef(0);

  const reserve = useCallback((): ReservedPlanPrint | null => {
    const token = (activeTokenRef.current += 1);
    const clearIfCurrent = () => {
      if (activeTokenRef.current === token) setPrinting(null);
    };
    const settle = (cancel: () => void) => ({
      onReady: clearIfCurrent,
      onError: () => {
        clearIfCurrent();
        push(PREPARE_FAILED, 'bad');
      },
      onLoadError: () => {
        cancel();
        clearIfCurrent();
        push(PREPARE_FAILED, 'bad');
      },
    });

    // A framed host treats window.open as a navigation of this page: blank
    // document, then a reload. Stay on the in-page preview instead.
    if (planPrintHostAllowsPopup()) {
      const hrefBefore = window.location.href;
      const popup = window.open('', '_blank');
      if (popup && popup !== window) {
        try {
          popup.opener = null;
        } catch {
          // Cross-origin frame guards may disallow writing opener.
        }
      }
      const stoleHost = window.location.href !== hrefBefore;
      if (stoleHost) {
        try {
          window.history.back();
        } catch {
          // The preview below still delivers the pack.
        }
      }
      const foreign = popup != null && popup !== window && !popup.closed;
      if (!stoleHost && foreign && writePlanPrintDocument(popup, PLACEHOLDER_HTML)) {
        const closePopup = () => {
          clearIfCurrent();
          if (popup !== window && !popup.closed) popup.close();
        };
        const handlers = settle(closePopup);
        return {
          cancel: closePopup,
          print: (kind, source) => {
            setPrinting(kind);
            void import('./planPrint')
              .then(({ renderPlanPrintInPopup }) => {
                renderPlanPrintInPopup(popup, kind, source, handlers);
              })
              .catch(handlers.onLoadError);
          },
        };
      }
      if (!stoleHost && foreign) popup.close();
    }

    let preview;
    try {
      preview = openPlanPrintPreview();
    } catch {
      push(POPUP_BLOCKED, 'bad');
      return null;
    }
    if (!preview.write(PLACEHOLDER_HTML)) {
      preview.close();
      push(POPUP_BLOCKED, 'bad');
      return null;
    }
    const closePreview = () => {
      clearIfCurrent();
      preview.close();
    };
    const handlers = settle(closePreview);
    return {
      cancel: closePreview,
      print: (kind, source) => {
        setPrinting(kind);
        void import('./planPrint')
          .then(({ renderPlanPrintInPreview }) => {
            renderPlanPrintInPreview(preview, kind, source, handlers);
          })
          .catch(handlers.onLoadError);
      },
    };
  }, [push]);

  return { printing, reserve };
}
