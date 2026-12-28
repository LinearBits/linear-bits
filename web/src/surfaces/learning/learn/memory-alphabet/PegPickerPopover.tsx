import { useCallback, useId, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from 'lucide-react';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useMemoryAlphabetLocale } from './memoryAlphabetLocale';
import { PegInspector, type PegInspectorProps } from './PegInspector';
import './memory-alphabet-picker.css';

const WORDS = {
  en: {
    collectionLabel: 'Picture collection',
    allPicturesLabel: 'All pictures',
    everydayLabel: 'Everyday objects',
    title: (symbol: string) => `Choose a picture for ${symbol}`,
    close: 'Close picture picker',
    searchLabel: 'Find a picture',
    emptyLabel: 'No matching pictures. Try another word or make your own below.',
    detailsLabel: 'Your own picture & memory connection',
  },
  es: {
    collectionLabel: 'Colección de imágenes',
    allPicturesLabel: 'Todas las imágenes',
    everydayLabel: 'Objetos cotidianos',
    title: (symbol: string) => `Elige una imagen para ${symbol}`,
    close: 'Cerrar selector de imágenes',
    searchLabel: 'Buscar una imagen',
    emptyLabel: 'No hay imágenes que coincidan. Prueba otra palabra o crea la tuya abajo.',
    detailsLabel: 'Tu propia imagen y conexión de memoria',
  },
  fr: {
    collectionLabel: 'Collection d’images',
    allPicturesLabel: 'Toutes les images',
    everydayLabel: 'Objets du quotidien',
    title: (symbol: string) => `Choisissez une image pour ${symbol}`,
    close: 'Fermer le choix des images',
    searchLabel: 'Rechercher une image',
    emptyLabel: 'Aucune image correspondante. Essayez un autre mot ou créez la vôtre ci-dessous.',
    detailsLabel: 'Votre propre image et lien de mémoire',
  },
  ar: {
    collectionLabel: 'مجموعة الصور',
    allPicturesLabel: 'كل الصور',
    everydayLabel: 'أشياء يومية',
    title: (symbol: string) => `اختر صورة للرمز ${symbol}`,
    close: 'إغلاق اختيار الصور',
    searchLabel: 'ابحث عن صورة',
    emptyLabel: 'لا توجد صور مطابقة. جرّب كلمة أخرى أو اصنع صورتك أدناه.',
    detailsLabel: 'صورتك الخاصة والرابط الذي تريد تذكره',
  },
} as const;

export interface PegPickerPopoverProps extends Omit<PegInspectorProps, 'compact'> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: HTMLElement | null;
  disabled?: boolean;
}

const PICKER_MAX_HEIGHT = 640;
const PICKER_WIDTH = 920;

export function pegPickerVerticalLayout(
  anchor: Pick<DOMRect, 'top' | 'bottom'>,
  viewportHeight: number,
) {
  const margin = 12;
  const maxHeight = Math.max(0, Math.min(PICKER_MAX_HEIGHT, viewportHeight - margin * 2));
  const below = anchor.bottom + 10;
  const above = anchor.top - 10 - maxHeight;
  const top =
    below + maxHeight <= viewportHeight - margin
      ? below
      : above >= margin
        ? above
        : (viewportHeight - maxHeight) / 2;
  return {
    top: Math.max(margin, Math.min(top, viewportHeight - maxHeight - margin)),
    height: 'auto' as const,
    maxHeight,
    bottom: 'auto' as const,
  };
}

export function PegPickerPopover({
  open,
  onOpenChange,
  anchor,
  disabled = false,
  ...inspector
}: PegPickerPopoverProps) {
  const locale = useMemoryAlphabetLocale();
  const words = WORDS[locale.language];
  const titleId = useId();
  const anchorRef = useMemo(() => ({ current: anchor }), [anchor]);
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open: open && Boolean(anchor),
    onClose: close,
    anchorRef,
    align: 'center',
    panelWidth: PICKER_WIDTH,
    gap: 10,
    margin: 12,
  });
  useFocusTrap(open && Boolean(anchor) && Boolean(pos), panelRef, {
    initialFocusSelector: disabled ? '[data-picker-close]' : '[data-peg-option][tabindex="0"]',
    restoreFocusRef: anchorRef,
  });

  if (!open || !anchor || !pos || typeof document === 'undefined') return null;

  const verticalLayout = pegPickerVerticalLayout(
    anchor.getBoundingClientRect(),
    window.innerHeight,
  );

  return createPortal(
    <>
      <div className="peg-picker-backdrop" aria-hidden="true" />
      <div
        ref={panelRef}
        className="peg-picker-popover"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        lang={locale.language}
        dir={locale.direction}
        style={{
          ...panelStyle,
          ...verticalLayout,
          top: '50%',
          left: '50%',
          right: 'auto',
          bottom: 'auto',
          transform: 'translate(-50%, -50%)',
          width: Math.min(PICKER_WIDTH, window.innerWidth - 24),
          height: verticalLayout.maxHeight,
          maxHeight: verticalLayout.maxHeight,
        }}
      >
        <span className="peg-picker-popover__grabber" aria-hidden />
        <header className="peg-picker-popover__header">
          <span className="peg-picker-popover__symbol" aria-hidden>
            {inspector.peg.symbol}
          </span>
          <div className="peg-picker-popover__heading">
            <h2 id={titleId}>{words.title(inspector.peg.symbol)}</h2>
            <p className="sr-only">
              {locale.inspector.position(inspector.position.index + 1, inspector.position.total)}
            </p>
          </div>
          <div className="peg-picker-popover__actions">
            <span className="peg-picker-popover__steps">
              <button
                tabIndex={0}
                type="button"
                className="peg-picker-popover__step"
                aria-label={locale.inspector.previous}
                title={locale.inspector.previous}
                disabled={disabled || inspector.position.index <= 0}
                onClick={() => inspector.onStep(-1)}
              >
                <ChevronLeftIcon size={16} aria-hidden />
              </button>
              <span className="peg-picker-popover__count" aria-hidden>
                {inspector.position.index + 1}
                <span className="peg-picker-popover__count-sep">/</span>
                {inspector.position.total}
              </span>
              <button
                tabIndex={0}
                type="button"
                className="peg-picker-popover__step"
                aria-label={locale.inspector.next}
                title={locale.inspector.next}
                disabled={disabled || inspector.position.index >= inspector.position.total - 1}
                onClick={() => inspector.onStep(1)}
              >
                <ChevronRightIcon size={16} aria-hidden />
              </button>
            </span>
            <button
              tabIndex={0}
              type="button"
              data-picker-close
              className="peg-picker-popover__close"
              aria-label={words.close}
              onClick={close}
            >
              <XIcon size={16} aria-hidden />
            </button>
          </div>
        </header>
        <div className="peg-picker-popover__body">
          <fieldset
            className="peg-picker-popover__fieldset"
            disabled={disabled}
            ref={(node) => {
              node?.toggleAttribute('inert', disabled);
            }}
          >
            <PegInspector
              {...inspector}
              compact={words}
              onChoose={(...args) => {
                if (!disabled) inspector.onChoose(...args);
              }}
              onClear={(...args) => {
                if (!disabled) inspector.onClear(...args);
              }}
              onStep={(...args) => {
                if (!disabled) inspector.onStep(...args);
              }}
              onSaveHook={
                inspector.onSaveHook
                  ? (...args) => {
                      if (!disabled) inspector.onSaveHook?.(...args);
                    }
                  : undefined
              }
              onClearHook={
                inspector.onClearHook
                  ? (...args) => {
                      if (!disabled) inspector.onClearHook?.(...args);
                    }
                  : undefined
              }
            />
          </fieldset>
        </div>
      </div>
    </>,
    document.body,
  );
}
