import { useId, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import './product-layers.css';

export interface ProductHeroProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** Short pill above the headline. */
  eyebrow: ReactNode;
  /** Headline content; wrap the emphasised words in `<span className="lbx-accent">`. */
  title: ReactNode;
  titleId?: string;
  lede: ReactNode;
  ledeClassName?: string;
  /** Calls to action; style them with `lbx-btn lbx-btn--primary` or `lbx-btn--ghost`. */
  actions?: ReactNode;
  /** One quiet line under the actions. */
  fine?: ReactNode;
  /** Usually a `<ProductLayers focus=… />`. */
  layers?: ReactNode;
  /** Rendered last, inside the band (a product demo, for example). */
  children?: ReactNode;
}

/**
 * The suite's opening band: the deep-green, centred hero the company landing
 * uses, so every product landing opens the same way before its own story.
 */
export function ProductHero({
  eyebrow,
  title,
  titleId,
  lede,
  ledeClassName,
  actions,
  fine,
  layers,
  children,
  className,
  ...rest
}: ProductHeroProps) {
  const autoId = useId();
  const headingId = titleId ?? autoId;
  return (
    <section aria-labelledby={headingId} className={cn('lbx-hero', className)} {...rest}>
      <div aria-hidden className="lbx-hero__grid" />
      <div className="lbx-hero__inner">
        <p className="lbx-hero__chip">{eyebrow}</p>
        <h1 id={headingId} className="lbx-hero__title">
          {title}
        </h1>
        <p className={cn('lbx-hero__lede', ledeClassName)}>{lede}</p>
        {actions ? <div className="lbx-hero__actions">{actions}</div> : null}
        {fine ? <p className="lbx-hero__fine">{fine}</p> : null}
      </div>
      {layers ? <div className="lbx-hero__layers">{layers}</div> : null}
      {children}
    </section>
  );
}
