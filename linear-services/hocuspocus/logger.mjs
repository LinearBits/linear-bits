/**
 * Structured logger for the Hocuspocus collaboration relay.
 *
 * Emits single-line JSON by default (matching Go backend logs on Railway);
 * set HOCUSPOCUS_LOG_FORMAT=text for human-readable local output.
 */
const SCRUB_ATTR_KEYS = new Set([
  'email', 'to', 'cookie', 'set-cookie', 'authorization', 'bearer', 'password',
  'password_hash', 'token', 'access_token', 'refresh_token', 'secret', 'api_key',
  'x_api_key', 'apikey', 'client_secret', 'webhook_secret', 'private_key',
  'database_url', 'dsn', 'jwt', 'privatekey', 'clientsecret', 'passwordhash',
  'passphrase', 'signing_key', 'encryption_key', 'stripe_key', 'secret_key',
  'access_key', 'hmac_key', 'session_key', 'jwt_key', 'auth_key', 'openai_key',
  'resend_key', 'gemini_key', 'anthropic_key', 'csrf', 'csrf_token', 'otp',
  'credential', 'credentials', 'signature',
]);
const SCRUB_SUFFIXES = [...SCRUB_ATTR_KEYS].filter((k) => k.includes('_')).map((k) => `_${k}`);

const EMAIL_RE = /[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+\.[^\s@<>"'(),;:]+/g;
const DSN_RE = /([a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^:@/\s]*):([^\s/?#]+)@/g;
const QUERY_SECRET_RE = /([?&](?:token|key|api_key|apikey|access_token|secret|sig|signature|x-amz-signature|x-amz-security-token)=)[^&\s"'<>#]+/gi;
const TOKEN_RE = /(bearer\s+[A-Za-z0-9._\-+/=]+|basic\s+[A-Za-z0-9+/=]{8,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]+|sk-[A-Za-z0-9_-]{12,}|re_[A-Za-z0-9_]{12,}|whsec_[A-Za-z0-9]+|phc_[A-Za-z0-9]+|ljx_[A-Za-z0-9._-]+|aiza[0-9A-Za-z_-]{20,}|xox[bpasr]-[0-9A-Za-z-]+|gh[posru]_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,}|akia[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})/gi;

function normalizeKeySnake(key) {
  let out = '';
  for (let i = 0; i < key.length; i += 1) {
    const ch = key[i];
    if (ch === '-' || ch === '.') {
      out += '_';
    } else if (ch >= 'A' && ch <= 'Z') {
      if (i > 0) {
        const prev = key[i - 1];
        const prevLower = (prev >= 'a' && prev <= 'z') || (prev >= '0' && prev <= '9');
        const nextLower = i + 1 < key.length && key[i + 1] >= 'a' && key[i + 1] <= 'z';
        if (prevLower || (prev >= 'A' && prev <= 'Z' && nextLower)) out += '_';
      }
      out += ch.toLowerCase();
    } else {
      out += ch;
    }
  }
  return out;
}

export function shouldScrubKey(key) {
  if (!key) return false;
  const lower = String(key).toLowerCase();
  if (SCRUB_ATTR_KEYS.has(lower)) return true;
  if (lower.includes('.')) {
    const parts = lower.split('.');
    for (let i = 0; i < parts.length - 1; i += 1) {
      if (SCRUB_ATTR_KEYS.has(parts[i]) || SCRUB_ATTR_KEYS.has(normalizeKeySnake(parts[i]))) {
        return true;
      }
    }
  }
  const normalized = normalizeKeySnake(String(key));
  if (SCRUB_ATTR_KEYS.has(normalized)) return true;
  const lastSep = Math.max(lower.lastIndexOf('.'), lower.lastIndexOf('_'), lower.lastIndexOf('-'));
  if (lastSep >= 0 && SCRUB_ATTR_KEYS.has(lower.slice(lastSep + 1))) return true;
  return normalized.includes('_') && SCRUB_SUFFIXES.some((s) => normalized.endsWith(s));
}

export function redactText(text) {
  let s = String(text);
  if (!s) return s;
  if (s.includes('://') && s.includes('@')) s = s.replace(DSN_RE, '$1:[redacted]@');
  if (s.includes('@')) s = s.replace(EMAIL_RE, '[email]');
  if ((s.includes('?') || s.includes('&')) && s.includes('=')) {
    s = s.replace(QUERY_SECRET_RE, '$1[redacted]');
  }
  if (TOKEN_RE.test(s)) {
    TOKEN_RE.lastIndex = 0;
    s = s.replace(TOKEN_RE, '[redacted]');
  }
  return s;
}

function normalizeError(err) {
  if (err instanceof Error) {
    return {
      error: redactText(err.message),
      ...(err.code ? { error_code: String(err.code) } : {}),
    };
  }
  return { error: redactText(err) };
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
  if (typeof value === 'string') return redactText(value);
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Error) return normalizeError(value);
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
  if (value instanceof URL) return redactText(value.toString());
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
      if (shouldScrubKey(key)) continue;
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
    const text = redactText(msg);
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
