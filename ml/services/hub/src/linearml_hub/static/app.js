"use strict";

const API_URL = "/api/v1/overview";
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

function renderLoadingPlaceholders() {
  refs.fleetKpis.replaceChildren(
    ...Array.from({ length: 6 }, () => createSkeleton("skeleton-kpi")),
  );
  refs.serviceGrid.replaceChildren(
    ...Array.from({ length: 3 }, () => createSkeleton("skeleton-card")),
  );
  refs.toolGrid.replaceChildren(
    ...Array.from({ length: 3 }, () => createSkeleton("skeleton-tool")),
  );
  refs.catalogBody.replaceChildren();
  refs.catalogTable.hidden = true;
  refs.catalogEmpty.hidden = false;
  refs.catalogEmpty.replaceChildren(
    createEmptyState("…", "Loading model inventory", "The hub is discovering models across every service."),
  );
  refs.fleetKpis.setAttribute("aria-busy", "true");
  refs.serviceGrid.setAttribute("aria-busy", "true");
  refs.toolGrid.setAttribute("aria-busy", "true");
}

function renderUnavailableState() {
  refs.fleetKpis.replaceChildren(
    createElement("div", {
      className: "empty-state",
      children: [
        createEmptyState("--", "Fleet summary unavailable", "Retry the overview request to restore live fleet metrics."),
      ],
    }),
  );
  refs.serviceGrid.replaceChildren(
    createElement("div", {
      className: "empty-state",
      children: [
        createEmptyState("--", "Service status unavailable", "The control plane could not return its service inventory."),
      ],
    }),
  );
  refs.catalogBody.replaceChildren();
  refs.catalogTable.hidden = true;
  refs.catalogEmpty.hidden = false;
  refs.catalogEmpty.replaceChildren(
    createEmptyState("--", "Model catalog unavailable", "The model inventory will return after the API reconnects."),
  );
  refs.toolGrid.replaceChildren(
    createElement("div", {
      className: "empty-state",
      children: [
        createEmptyState("--", "Toolchain unavailable", "Integration links could not be loaded from the hub API."),
      ],
    }),
  );
  refs.fleetKpis.setAttribute("aria-busy", "false");
  refs.serviceGrid.setAttribute("aria-busy", "false");
  refs.toolGrid.setAttribute("aria-busy", "false");
}

function renderKpis(summary) {
  const cards = [
    {
      label: "Services",
      value: summary.totalServices,
      description: "Registered workloads",
      tone: "",
    },
    {
      label: "Ready",
      value: summary.readyServices,
      description: "Serving normally",
      tone: "good",
    },
    {
      label: "Degraded",
      value: summary.degradedServices,
      description: "Needs attention",
      tone: summary.degradedServices ? "warning" : "",
    },
    {
      label: "Offline",
      value: summary.offlineServices,
      description: "Currently unreachable",
      tone: summary.offlineServices ? "danger" : "",
    },
    {
      label: "Models",
      value: summary.totalModels,
      description: "Unified inventory",
      tone: "",
    },
    {
      label: "Capabilities",
      value: summary.totalCapabilities,
      description: "Available operations",
      tone: "",
    },
  ];

  refs.fleetKpis.replaceChildren(
    ...cards.map((card) =>
      createElement("article", {
        className: `kpi-card${card.tone ? ` kpi-card--${card.tone}` : ""}`,
        children: [
          createElement("span", { className: "kpi-label", text: card.label }),
          createElement("strong", { className: "kpi-value", text: formatCount(card.value) }),
          createElement("span", { className: "kpi-description", text: card.description }),
        ],
      }),
    ),
  );
  refs.fleetKpis.setAttribute("aria-busy", "false");
}

function createServiceStat(label, value, title = "") {
  return createElement("div", {
    className: "service-stat",
    children: [
      createElement("span", { text: label }),
      createElement("strong", { text: value, attrs: title ? { title } : {} }),
    ],
  });
}

function renderServiceCard(service) {
  const tone = statusTone(service.status, service);
  const capabilities = service.capabilities.slice(0, 6).map((capability) =>
    createElement("span", { className: "capability", text: capability }),
  );
  if (service.capabilities.length > 6) {
    capabilities.push(
      createElement("span", {
        className: "capability",
        text: `+${service.capabilities.length - 6} more`,
      }),
    );
  }
  if (!capabilities.length) {
    capabilities.push(createElement("span", { className: "capability", text: "No capabilities reported" }));
  }

  const checkedAt = service.lastChecked || state.overview.generatedAt;
  const actions = [];
  if (service.baseUrl) {
    actions.push(createSafeLink("Open service", service.baseUrl));
  }
  if (service.docsUrl) {
    actions.push(createSafeLink("API docs", service.docsUrl));
  }
  if (!actions.length) {
    actions.push(createElement("span", { className: "link-disabled", text: "No service links reported" }));
  }

  return createElement("article", {
    className: `service-card service-card--${tone}`,
    children: [
      createElement("div", {
        className: "service-card-header",
        children: [
          createElement("div", {
            className: "service-identity",
            children: [
              createElement("span", {
                className: "service-mark",
                text: initials(service.application),
                attrs: { "aria-hidden": "true" },
              }),
              createElement("div", {
                className: "service-title",
                children: [
                  createElement("h3", { text: service.name, attrs: { title: service.name } }),
                  createElement("p", {
                    text: `${service.application} · ${service.owner}`,
                    attrs: { title: `${service.application} · Owner: ${service.owner}` },
                  }),
                ],
              }),
            ],
          }),
          createStatusBadge(service.status, service),
        ],
      }),
      createElement("p", { className: "service-description", text: service.description }),
      createElement("div", { className: "capability-list", children: capabilities }),
      createElement("div", {
        className: "service-stats",
        children: [
          createServiceStat("Models", formatCount(service.catalogCount)),
          createServiceStat("Latency", formatLatency(service.latencyMs)),
          createServiceStat("Checked", relativeTime(checkedAt), fullTimestamp(checkedAt)),
        ],
      }),
      createElement("div", { className: "card-actions", children: actions }),
    ],
  });
}

function renderServices(services, summary) {
  if (!services.length) {
    refs.serviceGrid.replaceChildren(
      createElement("div", {
        className: "empty-state",
        children: [
          createEmptyState("00", "No services registered", "Add a service to the hub manifest to begin fleet discovery."),
        ],
      }),
    );
  } else {
    refs.serviceGrid.replaceChildren(...services.map(renderServiceCard));
  }
  refs.serviceGrid.setAttribute("aria-busy", "false");
  refs.fleetReadiness.textContent = `${formatCount(summary.readyServices)} of ${formatCount(summary.totalServices)} services ready`;
}

function flattenModels(services) {
  return services.flatMap((service) =>
    service.catalog.map((model) => ({
      ...model,
      serviceId: service.id,
      serviceName: service.name,
      application: service.application,
    })),
  );
}

function replaceSelectOptions(select, values, allLabel, selectedValue) {
  const options = [createElement("option", { text: allLabel, attrs: { value: "all" } })];
  for (const value of values) {
    options.push(createElement("option", { text: value.label, attrs: { value: value.value } }));
  }
  select.replaceChildren(...options);
  const allowed = new Set(["all", ...values.map((value) => value.value)]);
  select.value = allowed.has(selectedValue) ? selectedValue : "all";
  return select.value;
}

function uniqueFilterValues(values) {
  const labels = new Map();
  for (const value of values) {
    const label = asString(value);
    const normalized = label.toLocaleLowerCase();
    if (label && !labels.has(normalized)) {
      labels.set(normalized, label);
    }
  }
  return [...labels.entries()]
    .map(([value, label]) => ({ label, value }))
    .sort((left, right) => left.label.localeCompare(right.label));
}

function syncCatalogFilters(models) {
  const applications = uniqueFilterValues(models.map((model) => model.application));
  const statuses = uniqueFilterValues(models.map((model) => model.status)).map((status) => ({
    ...status,
    label: titleCase(status.label),
  }));

  state.application = replaceSelectOptions(
    refs.applicationFilter,
    applications,
    "All applications",
    state.application,
  );
  state.modelStatus = replaceSelectOptions(
    refs.statusFilter,
    statuses,
    "All statuses",
    state.modelStatus,
  );
}

function modelSearchText(model) {
  const metricText = Object.entries(model.metrics)
    .map(([key, value]) => `${key} ${asString(value)}`)
    .join(" ");
  return [
    model.id,
    model.name,
    model.version,
    model.kind,
    model.status,
    model.serviceName,
    model.application,
    metricText,
  ]
    .join(" ")
    .toLocaleLowerCase();
}

function filteredModels(models) {
  const query = state.query.toLocaleLowerCase();
  return models.filter((model) => {
    const matchesQuery = !query || modelSearchText(model).includes(query);
    const matchesApplication =
      state.application === "all" || model.application.toLocaleLowerCase() === state.application;
    const matchesStatus =
      state.modelStatus === "all" || model.status.toLocaleLowerCase() === state.modelStatus;
    return matchesQuery && matchesApplication && matchesStatus;
  });
}

function createTableCell(label, children) {
  return createElement("td", {
    attrs: { "data-label": label },
    children: Array.isArray(children) ? children : [children],
  });
}

function renderModelRow(model) {
  const metricEntries = Object.entries(model.metrics).slice(0, 3);
  const metricContent = metricEntries.length
    ? metricEntries.map(([key, value]) =>
        createElement("span", {
          className: "metric-chip",
          text: `${key} ${formatMetricValue(value)}`,
          attrs: { title: `${key}: ${formatMetricValue(value)}` },
        }),
      )
    : [createElement("span", { className: "table-value", text: "Not reported" })];

  return createElement("tr", {
    children: [
      createTableCell("Model", [
        createElement("span", { className: "model-name", text: model.name, attrs: { title: model.name } }),
        createElement("span", { className: "model-id", text: model.id, attrs: { title: model.id } }),
      ]),
      createTableCell(
        "Application",
        createElement("span", {
          className: "table-value",
          text: model.application,
          attrs: { title: `${model.application} · ${model.serviceName}` },
        }),
      ),
      createTableCell("Version", createElement("span", { className: "table-value", text: model.version })),
      createTableCell("Kind", createElement("span", { className: "table-value", text: model.kind })),
      createTableCell("Status", createStatusBadge(model.status)),
      createTableCell("Metrics", createElement("div", { className: "metric-cell", children: metricContent })),
    ],
  });
}

function renderCatalog(models, synchronizeFilters = false) {
  if (synchronizeFilters) {
    syncCatalogFilters(models);
  }
  const visibleModels = filteredModels(models);
  const filtersActive =
    Boolean(state.query) || state.application !== "all" || state.modelStatus !== "all";

  refs.clearFilters.hidden = !filtersActive;
  refs.catalogCount.textContent = filtersActive
    ? `${formatCount(visibleModels.length)} of ${formatCount(models.length)} models`
    : `${formatCount(models.length)} models`;

  if (!visibleModels.length) {
    refs.catalogBody.replaceChildren();
    refs.catalogTable.hidden = true;
    refs.catalogEmpty.hidden = false;
    refs.catalogEmpty.replaceChildren(
      createEmptyState(
        filtersActive ? "0?" : "00",
        filtersActive ? "No models match these filters" : "No models registered",
        filtersActive
          ? "Clear or broaden the current filters to see more of the catalog."
          : "Models will appear here as applications publish their catalogs.",
      ),
    );
    return;
  }

  refs.catalogBody.replaceChildren(...visibleModels.map(renderModelRow));
  refs.catalogTable.hidden = false;
  refs.catalogEmpty.hidden = true;
  refs.catalogEmpty.replaceChildren();
}

function renderToolCard(tool) {
  const actions = [];
  if (tool.url) {
    actions.push(createSafeLink("Launch tool", tool.url));
  }
  if (tool.sourceUrl) {
    actions.push(createSafeLink("View source", tool.sourceUrl));
  }
  if (!actions.length) {
    actions.push(createElement("span", { className: "link-disabled", text: "No links reported" }));
  }

  return createElement("article", {
    className: "tool-card",
    children: [
      createElement("div", {
        className: "tool-card-header",
        children: [
          createElement("span", {
            className: "tool-mark",
            text: initials(tool.name),
            attrs: { "aria-hidden": "true" },
          }),
          createElement("div", {
            className: "tool-title",
            children: [
              createElement("h3", { text: tool.name }),
              createElement("p", { text: tool.category }),
            ],
          }),
        ],
      }),
      createElement("p", { className: "tool-description", text: tool.description }),
      createElement("div", { className: "card-actions", children: actions }),
    ],
  });
}

function renderTools(tools) {
  refs.toolCount.textContent = `${formatCount(tools.length)} integrated tool${tools.length === 1 ? "" : "s"}`;
  if (!tools.length) {
    refs.toolGrid.replaceChildren(
      createElement("div", {
        className: "empty-state",
        children: [
          createEmptyState("OS", "No tools configured", "Open-source integrations will appear here when they are registered."),
        ],
      }),
    );
  } else {
    refs.toolGrid.replaceChildren(...tools.map(renderToolCard));
  }
  refs.toolGrid.setAttribute("aria-busy", "false");
}

function renderOverview() {
  if (!state.overview) {
    return;
  }
  renderKpis(state.overview.summary);
  renderServices(state.overview.services, state.overview.summary);
  const models = flattenModels(state.overview.services);
  renderCatalog(models, true);
  renderTools(state.overview.tools);
  updateFreshness();
}

function overallTone(summary) {
  if (summary.offlineServices > 0) {
    return "offline";
  }
  if (summary.degradedServices > 0) {
    return "degraded";
  }
  return "ready";
}

function updateFreshness() {
  if (!state.overview) {
    refs.freshnessLabel.textContent = state.loading
      ? "Connecting to the control plane"
      : "Control plane unavailable";
    refs.connectionDot.className = `status-dot status-dot--${state.loading ? "neutral" : "offline"}`;
    return;
  }
  const summary = state.overview.summary;
  const generatedAt = state.overview.generatedAt;
  const age = generatedAt ? relativeTime(generatedAt) : "just now";
  refs.freshnessLabel.textContent = `${formatCount(summary.readyServices)}/${formatCount(summary.totalServices)} services ready · Updated ${age}`;
  refs.freshnessLabel.title = generatedAt ? fullTimestamp(generatedAt) : "Current response";
  refs.connectionDot.className = `status-dot status-dot--${overallTone(summary)}`;
}

function hideSystemMessage() {
  refs.systemMessage.hidden = true;
  refs.systemMessage.className = "system-message";
  refs.systemMessage.replaceChildren();
}

function showSystemMessage(type, message, actionLabel = "", action = null) {
  const children = [createElement("p", { text: message })];
  if (actionLabel && typeof action === "function") {
    const button = createElement("button", {
      className: "button button--ghost button--compact",
      text: actionLabel,
      attrs: { type: "button" },
    });
    button.addEventListener("click", action);
    children.push(button);
  }
  refs.systemMessage.className = `system-message system-message--${type}`;
  refs.systemMessage.setAttribute("role", type === "error" ? "alert" : "status");
  refs.systemMessage.replaceChildren(...children);
  refs.systemMessage.hidden = false;
}

function setLoading(loading) {
  state.loading = loading;
  refs.refreshButton.disabled = loading;
  refs.refreshButton.classList.toggle("is-loading", loading);
  refs.refreshButton.setAttribute("aria-busy", String(loading));
  updateFreshness();
}

async function refreshOverview() {
  if (state.controller) {
    state.controller.abort();
  }

  const controller = new AbortController();
  state.controller = controller;
  setLoading(true);
  if (!state.overview) {
    hideSystemMessage();
    renderLoadingPlaceholders();
  }

  let didTimeout = false;
  const timeoutId = window.setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(API_URL, {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Overview request returned HTTP ${response.status}.`);
    }
    const payload = await response.json();
    if (state.controller !== controller) {
      return;
    }
    state.overview = normalizeOverview(payload);
    hideSystemMessage();
    renderOverview();
  } catch (error) {
    if (controller.signal.aborted && !didTimeout) {
      return;
    }
    console.error("Unable to load the ML hub overview.", error);
    if (state.overview) {
      showSystemMessage(
        "warning",
        "The latest refresh failed. The dashboard is showing the last successful snapshot.",
        "Try again",
        refreshOverview,
      );
    } else {
      renderUnavailableState();
      showSystemMessage(
        "error",
        didTimeout
          ? "The overview request timed out. Check the hub API and try again."
          : "The hub overview is unavailable. Check that the API is running and try again.",
        "Retry",
        refreshOverview,
      );
      refs.fleetReadiness.textContent = "Status unavailable";
      refs.catalogCount.textContent = "Inventory unavailable";
      refs.toolCount.textContent = "Integrations unavailable";
    }
  } finally {
    window.clearTimeout(timeoutId);
    if (state.controller === controller) {
      state.controller = null;
      setLoading(false);
    }
  }
}

function handleCatalogFilters() {
  if (!state.overview) {
    return;
  }
  state.query = refs.catalogSearch.value.trim();
  state.application = refs.applicationFilter.value;
  state.modelStatus = refs.statusFilter.value;
  renderCatalog(flattenModels(state.overview.services));
}

function clearCatalogFilters() {
  state.query = "";
  state.application = "all";
  state.modelStatus = "all";
  refs.catalogSearch.value = "";
  refs.applicationFilter.value = "all";
  refs.statusFilter.value = "all";
  if (state.overview) {
    renderCatalog(flattenModels(state.overview.services));
  }
  refs.catalogSearch.focus();
}

async function copyQuickstart() {
  const command = refs.quickstartCommand.textContent;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(command);
    } else {
      const textarea = createElement("textarea", {
        text: command,
        attrs: { readonly: true, "aria-hidden": "true" },
      });
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.append(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      textarea.remove();
      if (!copied) {
        throw new Error("Copy command was rejected.");
      }
    }
    refs.copyButton.textContent = "Copied";
    refs.copyStatus.textContent = "Quickstart command copied to clipboard.";
  } catch {
    refs.copyButton.textContent = "Select";
    refs.copyStatus.textContent = "Copy was unavailable. Select the command manually.";
  }
  window.setTimeout(() => {
    refs.copyButton.textContent = "Copy";
  }, 1800);
}

function setupSectionNavigation() {
  const links = [...document.querySelectorAll(".nav-link")];
  const sections = links
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);
  if (!("IntersectionObserver" in window) || !sections.length) {
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];
      if (!visible) {
        return;
      }
      for (const link of links) {
        link.classList.toggle("is-active", link.getAttribute("href") === `#${visible.target.id}`);
      }
    },
    { rootMargin: "-20% 0px -65%", threshold: [0.05, 0.2] },
  );
  for (const section of sections) {
    observer.observe(section);
  }
}

function cacheReferences() {
  refs.refreshButton = document.querySelector("#refresh-button");
  refs.freshnessLabel = document.querySelector("#freshness-label");
  refs.connectionDot = document.querySelector("#connection-dot");
  refs.systemMessage = document.querySelector("#system-message");
  refs.fleetKpis = document.querySelector("#fleet-kpis");
  refs.fleetReadiness = document.querySelector("#fleet-readiness");
  refs.serviceGrid = document.querySelector("#service-grid");
  refs.catalogSearch = document.querySelector("#catalog-search");
  refs.applicationFilter = document.querySelector("#application-filter");
  refs.statusFilter = document.querySelector("#status-filter");
  refs.clearFilters = document.querySelector("#clear-filters");
  refs.catalogCount = document.querySelector("#catalog-count");
  refs.catalogTable = document.querySelector(".model-table");
  refs.catalogBody = document.querySelector("#catalog-body");
  refs.catalogEmpty = document.querySelector("#catalog-empty");
  refs.toolCount = document.querySelector("#tool-count");
  refs.toolGrid = document.querySelector("#tool-grid");
  refs.quickstartCommand = document.querySelector("#quickstart-command");
  refs.copyButton = document.querySelector("#copy-command");
  refs.copyStatus = document.querySelector("#copy-status");
}

function bindEvents() {
  refs.refreshButton.addEventListener("click", refreshOverview);
  refs.catalogSearch.addEventListener("input", handleCatalogFilters);
  refs.applicationFilter.addEventListener("change", handleCatalogFilters);
  refs.statusFilter.addEventListener("change", handleCatalogFilters);
  refs.clearFilters.addEventListener("click", clearCatalogFilters);
  refs.copyButton.addEventListener("click", copyQuickstart);
}

function initialize() {
  cacheReferences();
  bindEvents();
  setupSectionNavigation();
  refs.quickstartCommand.textContent = `curl -s '${window.location.origin}${API_URL}' | jq '.summary'`;
  window.setInterval(updateFreshness, 30000);
  refreshOverview();
}

document.addEventListener("DOMContentLoaded", initialize);
