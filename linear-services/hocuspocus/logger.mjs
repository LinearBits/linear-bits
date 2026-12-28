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

const MAX_LOG_DEPTH = 6;
const MAX_LOG_NODES = 200;

function sanitizeLogValue(value, ancestors = new WeakSet(), depth = 0, budget = { left: MAX_LOG_NODES }) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Error) return normalizeError(value);
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
  if (value instanceof URL) return value.toString();
  if (Buffer.isBuffer(value)) return value.toJSON();
  if (ancestors.has(value)) return '[Circular]';
  if (depth >= MAX_LOG_DEPTH || budget.left <= 0) return '[Truncated]';
  budget.left -= 1;
  if (typeof value.toJSON === 'function') {
    try {
      return sanitizeLogValue(value.toJSON(), ancestors, depth + 1, budget);
    } catch {
      return '[Unserializable]';
    }
  }
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => sanitizeLogValue(item, ancestors, depth + 1, budget));
    }
    const out = {};
    for (const key of Object.keys(value)) {
      try {
        out[key] = sanitizeLogValue(value[key], ancestors, depth + 1, budget);
      } catch {
        out[key] = '[Unserializable]';
      }
    }
    return out;
  } finally {
    ancestors.delete(value);
  }
}

function safeStringify(value) {
  try {
    return JSON.stringify(sanitizeLogValue(value));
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
