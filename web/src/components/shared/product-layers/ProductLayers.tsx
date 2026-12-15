import {
  useId,
  type AnchorHTMLAttributes,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { getAppBasePath } from '@/lib/navigation/appRoute';
import { AppGlyph } from '@/lib/products/AppGlyph';
import {
  PRODUCT_APPS,
  PRODUCT_LAYERS,
  productPath,
  type ProductApp,
  type ProductLayer,
  type ProductLayerId,
} from '@/lib/products/productCatalog';
import './product-layers.css';

type LinkAttrs = AnchorHTMLAttributes<HTMLAnchorElement>;

export interface ProductLayersProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * Puts one layer in front with its apps; the others rest beneath it as slim
   * sheets that link to their own landing. Without it every layer is open.
   */
  focus?: ProductLayerId;
  /** Layers whose product is not open yet: their apps show without links. */
  soon?: readonly ProductLayerId[];
  availableApps?: readonly ProductApp[];
  appHref?: (app: ProductApp) => string;
  layerHref?: (layer: ProductLayer) => string;
  /** Extra anchor attributes per href, such as a new tab for another origin. */
  linkProps?: (href: string) => LinkAttrs;
  /** Lets a single-page host take over a click; call `preventDefault` to do so. */
  onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void;
}

const sameOrigin = (path: string) => `${getAppBasePath()}${path}`;
const defaultAppHref = (app: ProductApp) => sameOrigin(productPath(app.surface, app.appPath));
const defaultLayerHref = (layer: ProductLayer) => sameOrigin(layer.landingPath);

/**
 * The suite's layered app launcher: one stratum per layer, each a calm row of
 * app tiles resting on two ghost sheets so the rows read as a stack.
 */
export function ProductLayers({
  focus,
  soon = [],
  availableApps = PRODUCT_APPS,
  appHref = defaultAppHref,
  layerHref = defaultLayerHref,
  linkProps,
  onNavigate,
  className,
  ...rest
}: ProductLayersProps) {
  const front = focus ? PRODUCT_LAYERS.find((l) => l.id === focus) : undefined;
  const ordered = front ? [front, ...PRODUCT_LAYERS.filter((l) => l !== front)] : PRODUCT_LAYERS;

  const uid = useId();
  const link = (href: string, className: string, children: ReactNode) => (
    <a
      className={className}
      href={href}
      {...linkProps?.(href)}
      onClick={onNavigate ? (event) => onNavigate(href, event) : undefined}
    >
      {children}
    </a>
  );

  return (
    <div className={cn('lbx-strata', className)} data-focus={focus} {...rest}>
      {ordered.map((layer, depth) => {
        const isSoon = soon.includes(layer.id);
        const compact = Boolean(front) && layer !== front;
        const apps = availableApps.filter((a) => a.layer === layer.id);
        const labelId = `${uid}-${layer.id}`;
        return (
          <div
            key={layer.id}
            role="group"
            aria-labelledby={labelId}
            data-layer={layer.id}
            data-compact={compact ? '' : undefined}
            className="lbx-stratum"
            style={{ '--depth': depth } as CSSProperties}
          >
            <span aria-hidden className="lbx-sheet lbx-sheet--far" />
            <span aria-hidden className="lbx-sheet lbx-sheet--near" />
            <div className="lbx-plane">
              <div className="lbx-plane__head">
                <span aria-hidden className="lbx-plane__dot" />
                <p id={labelId} className="lbx-plane__name">
                  {layer.label}
                </p>
                <p className="lbx-plane__blurb">{layer.blurb}</p>
                {isSoon && <span className="lbx-plane__soon">Coming soon</span>}
                {compact &&
                  !isSoon &&
                  link(
                    layerHref(layer),
                    'lbx-plane__link',
                    <>
                      <span>{layer.product}</span>
                      <ArrowRight aria-hidden className="lbx-plane__arrow" />
                    </>,
                  )}
              </div>
              {compact ? (
                <div aria-hidden className="lbx-plane__minis">
                  {apps.map((app) => (
                    <span key={app.id} className="lbx-mini">
                      <AppGlyph id={app.id} />
                    </span>
                  ))}
                </div>
              ) : (
                <ul className="lbx-plane__apps">
                  {apps.map((app, i) => {
                    const body = (
                      <>
                        <span className="lbx-app__icon">
                          <AppGlyph id={app.id} />
                        </span>
                        <span className="lbx-app__label">{app.name}</span>
                      </>
                    );
                    return (
                      <li key={app.id} style={{ '--i': i } as CSSProperties}>
                        {isSoon ? (
                          <span className="lbx-app" data-soon="">
                            {body}
                            <span className="lbx-sr">(coming soon)</span>
                          </span>
                        ) : (
                          link(appHref(app), 'lbx-app', body)
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
