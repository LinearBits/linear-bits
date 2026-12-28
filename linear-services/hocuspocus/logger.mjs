/**
 * Structured logger for the Hocuspocus collaboration relay.
 *
 * Emits single-line JSON by default (matching Go backend logs on Railway);
 * set HOCUSPOCUS_LOG_FORMAT=text for human-readable local output.
 */
function normalizeError(err) {
  if (err instanceof Error) {
    return {
      error: err.message,
      ...(err.code ? { error_code: String(err.code) } : {}),
    };
  }
  return { error: String(err) };
}

function splitFields(errOrFields, maybeFields) {
  if (errOrFields === undefined || errOrFields === null) {
    return maybeFields && typeof maybeFields === 'object' ? maybeFields : {};
  }
  if (
    errOrFields instanceof Error ||
    typeof errOrFields !== 'object' ||
    Array.isArray(errOrFields)
  ) {
    return {
      ...normalizeError(errOrFields),
      ...(maybeFields && typeof maybeFields === 'object' ? maybeFields : {}),
    };
  }
  return errOrFields;
}

function safeStringify(value) {
  const seen = new WeakSet();
  try {
    return JSON.stringify(value, (_key, v) => {
      if (typeof v === 'bigint') return v.toString();
      if (v && typeof v === 'object') {
        if (seen.has(v)) return '[Circular]';
        seen.add(v);
      }
      return v;
    });
  } catch {
    return JSON.stringify({ error: 'unserializable log payload' });
  }
}

export function createRelayLogger({
  service = 'hocuspocus',
  format = 'json',
  out = process.stdout,
  err = process.stderr,
} = {}) {
  const write = (level, msg, fields = {}) => {
    const stream = level === 'info' ? out : err;
    const text = String(msg);
    if (format === 'text') {
      const extra = Object.keys(fields).length > 0 ? ` ${safeStringify(fields)}` : '';
      stream.write(`[${service}] ${level.toUpperCase()} ${text}${extra}\n`);
      return;
    }
    stream.write(
      `${safeStringify({
        ...fields,
        ts: new Date().toISOString(),
        level,
        service,
        msg: text,
      })}\n`,
    );
  };

  return {
    info(msg, fields) {
      write('info', msg, splitFields(fields));
    },
    warn(msg, fields) {
      write('warn', msg, splitFields(fields));
    },
    error(msg, errOrFields, fields) {
      write('error', msg, splitFields(errOrFields, fields));
    },
    errorCallback(msg, error) {
      const cleaned = String(msg).replace(/^\s*\[hocuspocus\]\s*/i, '').replace(/:\s*$/, '');
      write('error', cleaned, error === undefined ? {} : normalizeError(error));
    },
  };
}
