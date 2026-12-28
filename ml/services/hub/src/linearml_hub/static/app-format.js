"use strict";

const API_URL = "./api/v1/overview";
const API_KEY_STORAGE_KEY = "linearml_hub_api_key";
const REQUEST_TIMEOUT_MS = 12000;

const READY_STATES = new Set([
  "active",
  "available",
  "healthy",
  "online",
  "production",
  "ready",
  "running",
  "served",
  "trained",
]);
const DEGRADED_STATES = new Set([
  "candidate",
  "degraded",
  "pending",
  "staging",
  "training",
  "warning",
]);
const OFFLINE_STATES = new Set([
  "disabled",
  "error",
  "failed",
  "offline",
  "retired",
  "unavailable",
  "unreachable",
]);

const state = {
  overview: null,
  query: "",
  application: "all",
  modelStatus: "all",
  loading: false,
  controller: null,
};

const refs = {};

function asObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function asString(value, fallback = "") {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || fallback;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return fallback;
}

function asCount(value, fallback = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.max(0, Math.round(number));
}

function asLatency(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function normalizeBoolean(value, fallback = false) {
  return typeof value === "boolean" ? value : fallback;
}

function uniqueStrings(values) {
  const result = [];
  const seen = new Set();
  for (const value of asArray(values)) {
    const text = asString(value);
    const key = text.toLocaleLowerCase();
    if (text && !seen.has(key)) {
      result.push(text);
      seen.add(key);
    }
  }
  return result;
}

function normalizeMetrics(value) {
  const source = asObject(value);
  const metrics = {};
  for (const [key, rawValue] of Object.entries(source)) {
    const safeKey = asString(key);
    if (!safeKey) {
      continue;
    }
    if (["string", "number", "boolean"].includes(typeof rawValue)) {
      metrics[safeKey] = rawValue;
    } else if (rawValue === null) {
      metrics[safeKey] = "null";
    }
  }
  return metrics;
}

function normalizeModel(value, index) {
  const model = asObject(value);
  const id = asString(model.id, `model-${index + 1}`);
  return {
    id,
    name: asString(model.name, id),
    version: asString(model.version, "Unversioned"),
    kind: asString(model.kind, "Model"),
    status: asString(model.status, "Unknown"),
    metrics: normalizeMetrics(model.metrics),
  };
}

function normalizeService(value, index) {
  const service = asObject(value);
  const id = asString(service.id, `service-${index + 1}`);
  const catalog = asArray(service.catalog).map(normalizeModel);
  const reachable = normalizeBoolean(service.reachable, false);
  const ready = normalizeBoolean(service.ready, false);
  return {
    id,
    name: asString(service.name, id),
    application: asString(service.application, asString(service.name, id)),
    description: asString(service.description, "No service description is available."),
    baseUrl: asString(service.base_url),
    docsUrl: asString(service.docs_url),
    owner: asString(service.owner, "Unassigned"),
    capabilities: uniqueStrings(service.capabilities),
    status: asString(service.status, ready ? "Ready" : reachable ? "Degraded" : "Offline"),
    reachable,
    ready,
    latencyMs: asLatency(service.latency_ms),
    lastChecked: asString(service.last_checked),
    catalogCount: asCount(service.catalog_count, catalog.length),
    catalog,
  };
}

function normalizeTool(value, index) {
  const tool = asObject(value);
  const id = asString(tool.id, `tool-${index + 1}`);
  return {
    id,
    name: asString(tool.name, id),
    description: asString(tool.description, "No tool description is available."),
    url: asString(tool.url),
    category: asString(tool.category, "Platform"),
    sourceUrl: asString(tool.source_url),
  };
}

function normalizeOverview(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The overview response is not a JSON object.");
  }

  const source = asObject(value);
  const services = asArray(source.services).map(normalizeService);
  const tools = asArray(source.tools).map(normalizeTool);
  const summary = asObject(source.summary);
  const derivedReady = services.filter((service) => service.ready && service.reachable).length;
  const derivedOffline = services.filter((service) => !service.reachable).length;
  const derivedDegraded = services.filter(
    (service) => service.reachable && !service.ready,
  ).length;
  const derivedModels = services.reduce((total, service) => total + service.catalogCount, 0);
  const derivedCapabilities = services.reduce(
    (total, service) => total + service.capabilities.length,
    0,
  );

  return {
    generatedAt: asString(source.generated_at),
    summary: {
      totalServices: asCount(summary.total_services, services.length),
      readyServices: asCount(summary.ready_services, derivedReady),
      degradedServices: asCount(summary.degraded_services, derivedDegraded),
      offlineServices: asCount(summary.offline_services, derivedOffline),
      totalModels: asCount(summary.total_models, derivedModels),
      totalCapabilities: asCount(summary.total_capabilities, derivedCapabilities),
    },
    services,
    tools,
  };
}

function createElement(tagName, options = {}) {
  const element = document.createElement(tagName);
  if (options.className) {
    element.className = options.className;
  }
  if (options.text !== undefined && options.text !== null) {
    element.textContent = String(options.text);
  }
  if (options.attrs) {
    for (const [name, value] of Object.entries(options.attrs)) {
      if (value !== undefined && value !== null && value !== false) {
        element.setAttribute(name, value === true ? "" : String(value));
      }
    }
  }
  for (const child of options.children || []) {
    if (child instanceof Node) {
      element.append(child);
    } else if (child !== undefined && child !== null) {
      element.append(document.createTextNode(String(child)));
    }
  }
  return element;
}

function safeUrl(value) {
  const text = asString(value);
  if (!text) {
    return null;
  }
  try {
    const url = new URL(text, window.location.origin);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function createSafeLink(label, value, className = "card-link") {
  const url = safeUrl(value);
  if (!url) {
    return createElement("span", {
      className: "link-disabled",
      text: `${label} unavailable`,
      attrs: { "aria-disabled": "true" },
    });
  }

  const attributes = { href: url.href };
  if (url.origin !== window.location.origin) {
    attributes.target = "_blank";
    attributes.rel = "noopener noreferrer";
  }
  return createElement("a", {
    className,
    text: label,
    attrs: attributes,
  });
}

function initials(value) {
  const words = asString(value, "ML")
    .split(/[\s._/-]+/)
    .filter(Boolean);
  if (!words.length) {
    return "ML";
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toLocaleUpperCase();
  }
  return `${words[0][0]}${words[1][0]}`.toLocaleUpperCase();
}

function titleCase(value) {
  const text = asString(value, "Unknown").replace(/[_-]+/g, " ");
  return text.replace(/\b\w/g, (character) => character.toLocaleUpperCase());
}

function statusTone(status, service = null) {
  if (service && !service.reachable) {
    return "offline";
  }
  if (service && service.reachable && !service.ready) {
    return "degraded";
  }
  const normalized = asString(status).toLocaleLowerCase();
  if (READY_STATES.has(normalized)) {
    return "ready";
  }
  if (DEGRADED_STATES.has(normalized)) {
    return "degraded";
  }
  if (OFFLINE_STATES.has(normalized)) {
    return "offline";
  }
  return service && service.ready ? "ready" : "neutral";
}

function createStatusBadge(status, service = null) {
  const tone = statusTone(status, service);
  return createElement("span", {
    className: `status-badge status-badge--${tone}`,
    text: titleCase(status),
  });
}

function parseDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function relativeTime(value) {
  const date = parseDate(value);
  if (!date) {
    return "time unavailable";
  }
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  const absolute = Math.abs(seconds);
  if (absolute < 10) {
    return "just now";
  }
  if (absolute < 60) {
    return `${absolute} sec ${seconds >= 0 ? "ago" : "from now"}`;
  }
  const minutes = Math.round(absolute / 60);
  if (minutes < 60) {
    return `${minutes} min ${seconds >= 0 ? "ago" : "from now"}`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours} hr ${seconds >= 0 ? "ago" : "from now"}`;
  }
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ${seconds >= 0 ? "ago" : "from now"}`;
}

function fullTimestamp(value) {
  const date = parseDate(value);
  if (!date) {
    return "Not reported";
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(date);
}

function formatLatency(value) {
  if (value === null) {
    return "Not reported";
  }
  if (value < 1000) {
    return `${Math.round(value)} ms`;
  }
  return `${(value / 1000).toFixed(2)} s`;
}

function formatCount(value) {
  return new Intl.NumberFormat().format(asCount(value));
}

function formatMetricValue(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const absolute = Math.abs(value);
    if (absolute > 0 && absolute < 1) {
      return value.toFixed(3);
    }
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(value);
  }
  return asString(value, "—");
}

function createEmptyState(mark, title, description) {
  return createElement("div", {
    children: [
      createElement("span", { className: "empty-state-mark", text: mark, attrs: { "aria-hidden": "true" } }),
      createElement("strong", { text: title }),
      createElement("p", { text: description }),
    ],
  });
}

function createSkeleton(className) {
  return createElement("div", {
    className: `skeleton ${className}`,
    attrs: { "aria-hidden": "true" },
  });
}

