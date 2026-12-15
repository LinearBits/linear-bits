type BrowserErrorShape = {
  name?: unknown;
  message?: unknown;
  stack?: unknown;
};

type BrowserErrorEventShape = {
  message?: unknown;
  exception?: {
    values?: Array<{
      type?: unknown;
      value?: unknown;
      stacktrace?: {
        frames?: Array<{
          function?: unknown;
          filename?: unknown;
          abs_path?: unknown;
        }>;
      };
    }>;
  };
};

function errorShape(error: unknown): BrowserErrorShape {
  if (typeof error !== 'object' || error === null) {
    return { message: typeof error === 'string' ? error : String(error) };
  }
  return error as BrowserErrorShape;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** V8 `    at fn (url:1:2)` and Firefox/Safari `fn@url:1:2` (`global code@…`) frame lines. */
function stackFrames(stack: string): string[] {
  return stack
    .split('\n')
    .filter((line) => /^\s*at\s+/i.test(line) || /^[^@]*@\S+:\d+(?::\d+)?$/.test(line.trim()));
}

/** Exact browser/third-party failures with non-actionable root provenance. */
export function isExpectedExternalBrowserError(error: unknown): boolean {
  const source = errorShape(error);
  const message = text(source.message).trim();
  const stack = text(source.stack);
  const frames = stackFrames(stack);

  // Cross-origin script failures are deliberately reduced to this opaque text
  // by the browser, so retaining the reporting wrapper's stack cannot locate a bug.
  if (message === 'Script error.') return true;

  if (
    frames.length > 0 &&
    frames.every((frame) => /static\.cloudflareinsights\.com\/beacon(?:\.min)?\.js/i.test(frame))
  ) {
    return true;
  }

  if (
    text(source.name) === 'NotFoundError' &&
    /removeChild/i.test(message) &&
    /not a child/i.test(message)
  ) {
    if (
      frames.length >= 2 &&
      frames.every((line) => /__loadShare__react_mf_2_dom__loadShare__\.js-[\w-]+\.js/i.test(line))
    ) {
      return true;
    }
  }

  // A benign layout notice browsers raise through window.onerror; no app frame.
  if (
    /^ResizeObserver loop (?:limit exceeded|completed with undelivered notifications\.?)$/.test(
      message,
    )
  ) {
    return true;
  }

  // Outlook SafeLinks / Bing preview crawlers rejecting their own RPC shim.
  if (/Object Not Found Matching Id:\d+, MethodName:\w+, ParamCount:\d+/.test(message)) {
    return true;
  }

  // Edge-injected inline scripts call a random global (`self.0r29yhhlqekgny4`)
  // that a translator or blocker removed. The app never calls such a name, so
  // the rule holds only when no frame comes from one of our bundles.
  if (
    /^self\.(?=[a-z0-9]*\d)[a-z0-9]{8,} is not a function$/i.test(message) &&
    frames.every((frame) => !/\/assets\//.test(frame))
  ) {
    return true;
  }

  // A later app frame can be the caller seen in production; require the
  // throwing frame, not merely any frame, to come from the injected IAB bridge.
  return frames.length > 0 && /(?:^|[\s(@])iabjs:\/\//i.test(frames[0] ?? '');
}

/** Same predicate for errors captured directly by Sentry's global integration. */
export function isExpectedExternalBrowserEvent(event: BrowserErrorEventShape): boolean {
  const values = event.exception?.values ?? [];
  if (values.length === 0) return isExpectedExternalBrowserError({ message: event.message });
  return values.every((value) => {
    // Sentry stores oldest-to-newest; Error.stack puts the throwing frame first.
    const frames = value.stacktrace?.frames ?? [];
    const stack = [...frames]
      .reverse()
      .map(
        (frame) =>
          `    at ${[text(frame.function), text(frame.filename) || text(frame.abs_path)]
            .filter(Boolean)
            .join(' ')}`,
      )
      .join('\n');
    // A browser-global Script error has no usable exception frames. If Sentry
    // did recover frames, retain it rather than hiding a real linked failure.
    if (text(value.value).trim() === 'Script error.') return frames.length === 0;
    return isExpectedExternalBrowserError({
      name: value.type,
      message: value.value,
      stack,
    });
  });
}
