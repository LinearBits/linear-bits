import type { CSSProperties } from 'react';

export const billingBorder = '1px solid var(--border, rgba(148,163,184,0.35))';

export const billingCard: CSSProperties = {
  boxSizing: 'border-box',
  minWidth: 0,
  overflowWrap: 'anywhere',
  border: billingBorder,
  borderRadius: 8,
  padding: 16,
  color: 'var(--text, inherit)',
  background: 'var(--surface, rgba(148,163,184,0.06))',
};

export const billingHeading: CSSProperties = {
  margin: '0 0 10px',
  fontSize: 14,
  fontWeight: 600,
  lineHeight: 1.4,
};

export const billingAmount: CSSProperties = {
  fontSize: 20,
  lineHeight: 1.25,
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
  letterSpacing: '-0.02em',
};

export function billingButton(disabled = false, primary = false): CSSProperties {
  return {
    maxWidth: '100%',
    minHeight: 34,
    padding: '7px 12px',
    border: primary ? '1px solid transparent' : billingBorder,
    borderRadius: 6,
    background: primary ? 'var(--accent, #14734d)' : 'var(--surface, transparent)',
    color: primary ? 'var(--accent-contrast, white)' : 'inherit',
    fontFamily: 'inherit',
    fontSize: 13,
    fontWeight: 500,
    lineHeight: 1.35,
    whiteSpace: 'normal',
    overflowWrap: 'anywhere',
    outlineOffset: 3,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.6 : 1,
  };
}
