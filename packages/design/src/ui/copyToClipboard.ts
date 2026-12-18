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
    options.onError?.(new Error('Clipboard API unavailable'));
    return;
  }

  if (typeof textOrPromise === 'string') {
    clipboard.writeText(textOrPromise).then(
      () => options.onSuccess?.(),
      (error) => options.onError?.(error),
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
      clipboard.writeText(text).then(
        () => options.onSuccess?.(),
        (error) => options.onError?.(error),
      ),
    (error) => options.onError?.(error),
  );
}
