"use strict";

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
    const headers = { Accept: "application/json" };
    const apiKey = window.sessionStorage.getItem(API_KEY_STORAGE_KEY);
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    const response = await fetch(API_URL, {
      method: "GET",
      cache: "no-store",
      headers,
      signal: controller.signal,
    });
    if (response.status === 401) {
      const entered = window.prompt("Enter Linear ML Hub API key:");
      if (entered && entered.trim()) {
        window.sessionStorage.setItem(API_KEY_STORAGE_KEY, entered.trim());
        controller.abort();
        refreshOverview();
        return;
      }
      throw new Error("Overview request requires an API key (HTTP 401).");
    }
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
  const overviewUrl = new URL(API_URL, window.location.href).href;
  refs.quickstartCommand.textContent = `curl -s '${overviewUrl}' | jq '.summary'`;
  window.setInterval(updateFreshness, 30000);
  refreshOverview();
}

document.addEventListener("DOMContentLoaded", initialize);
