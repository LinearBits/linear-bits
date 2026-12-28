"use strict";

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

