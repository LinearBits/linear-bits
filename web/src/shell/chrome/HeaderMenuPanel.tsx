import { useLayoutEffect, useRef, type ComponentProps } from 'react';
import { createPortal } from 'react-dom';

type HeaderMenuPanelProps = ComponentProps<'div'> & { open: boolean };

export function HeaderMenuPanel({ open, style, ...props }: HeaderMenuPanelProps) {
  const lastPosition = useRef(style);
  useLayoutEffect(() => {
    if (open && style) lastPosition.current = style;
  }, [open, style]);

  const position = style ?? lastPosition.current;
  if (!position) return null;

  return createPortal(
    <div
      {...props}
      role="menu"
      style={position}
      hidden={!open}
      inert={!open}
      aria-hidden={open ? undefined : true}
    />,
    document.body,
  );
}
