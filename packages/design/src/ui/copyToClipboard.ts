/**
 * Safari-safe clipboard helper modeled on Supabase `packages/ui` `copyToClipboard`.
 *
 * Safari drops user-gesture activation across an `await`, causing
 * `navigator.clipboard.writeText` to reject when called after async work.
 * Pass a `Promise<string>` directly so `ClipboardItem` starts synchronously
 * inside the click handler; run UI feedback inside `onSuccess` / `onError`.
 */
export interface CopyToClipboardOptions {
  readonly onSuccess?: () => void;
  readonly onError?: (error: unknown) => void;
}

function legacyCopyText(text: string): boolean {
  try {
    if (typeof document === 'undefined' || typeof document.execCommand !== 'function') return false;
    if (!document.body) return false;
    const previous = document.activeElement as HTMLElement | null;
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.setAttribute('aria-hidden', 'true');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    document.body.appendChild(area);
    try {
      area.select();
      area.setSelectionRange?.(0, area.value.length);
      return document.execCommand('copy');
    } finally {
      area.remove();
      try {
        previous?.focus?.();
      } catch {
        /* the element may have been unmounted mid-copy */
      }
    }
  } catch {
    return false;
  }
}

export function copyToClipboard(
  textOrPromise: string | Promise<string>,
  optionsOrCallback?: CopyToClipboardOptions | (() => void),
): void {
  const options: CopyToClipboardOptions =
    typeof optionsOrCallback === 'function'
      ? { onSuccess: optionsOrCallback }
      : (optionsOrCallback ?? {});

  const clipboard = globalThis.navigator?.clipboard;
  if (!clipboard) {
    if (typeof textOrPromise === 'string' && legacyCopyText(textOrPromise)) {
      options.onSuccess?.();
      return;
    }
    options.onError?.(new Error('Clipboard API unavailable'));
    return;
  }

  if (typeof textOrPromise === 'string') {
    Promise.resolve(clipboard.writeText(textOrPromise)).then(
      () => options.onSuccess?.(),
      (error) => {
        if (legacyCopyText(textOrPromise)) options.onSuccess?.();
        else options.onError?.(error);
      },
    );
    return;
  }

  if (typeof ClipboardItem === 'function' && typeof clipboard.write === 'function') {
    const item = new ClipboardItem({
      'text/plain': textOrPromise.then((text) => new Blob([text], { type: 'text/plain' })),
    });
    clipboard.write([item]).then(
      () => options.onSuccess?.(),
      (error) => options.onError?.(error),
    );
    return;
  }

  textOrPromise.then(
    (text) =>
      Promise.resolve(clipboard.writeText(text)).then(
        () => options.onSuccess?.(),
        (error) => options.onError?.(error),
      ),
    (error) => options.onError?.(error),
  );
}
