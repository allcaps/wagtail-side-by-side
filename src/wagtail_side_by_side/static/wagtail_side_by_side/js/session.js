(function () {
  const SCROLL_SYNC_DEBOUNCE = 120;
  const SCROLL_SUPPRESS_MS = 600;
  const AURA_FADE_SPEED = 0.08;
  const PREVIEW_ENSURE_DELAY = 100;
  const PREVIEW_ENSURE_RETRIES = 20;
  let previewEnsureTimer = null;

  function getParams() {
    return new URLSearchParams(window.location.search);
  }

  function getPageIdFromPath() {
    const editMatch = window.location.pathname.match(/\/admin\/pages\/(\d+)\/edit\/?$/);
    if (editMatch) {
      return editMatch[1];
    }

    const chooseMatch = window.location.pathname.match(
      /\/admin\/side-by-side\/choose\/(\d+)\/?$/,
    );
    if (chooseMatch) {
      return chooseMatch[1];
    }

    return null;
  }

  function getRole() {
    if (window.location.pathname.includes("/admin/side-by-side/choose/")) {
      return "chooser";
    }
    return "edit";
  }

  function isEmbedded() {
    return getParams().get("embedded") === "1" && window.parent !== window;
  }

  function getEmbeddedWindowId(params) {
    return params.get("pane")
      || `wagtail-side-by-side-embedded-${Math.random().toString(36).slice(2)}`;
  }

  function injectBaseStyles() {
    if (document.getElementById("wagtail-side-by-side-styles")) {
      return;
    }

    const style = document.createElement("style");
    style.id = "wagtail-side-by-side-styles";
    style.textContent = `
      .wagtail-side-by-side-aura {
        z-index: 0;
      }

      .wagtail-side-by-side-mode .content-wrapper,
      .wagtail-side-by-side-mode .content {
        background: transparent;
      }

      .wagtail-side-by-side-mode [data-edit-form],
      .wagtail-side-by-side-mode [data-edit-form] > * {
        position: relative;
        z-index: 1;
      }

      .wagtail-side-by-side-mode .messages .buttons {
        display: none;
      }

      .wagtail-side-by-side-mode .messages > ul > li {
        position: relative;
      }

      .wagtail-side-by-side-mode .messages [data-side-by-side-dismiss-message] {
        align-items: center;
        background: transparent;
        border: 0;
        color: currentColor;
        cursor: pointer;
        display: inline-flex;
        inset-block-start: 50%;
        inset-inline-end: 1rem;
        justify-content: center;
        padding: 0.25rem;
        position: absolute;
        transform: translateY(-50%);
      }

      .wagtail-side-by-side-mode .messages [data-side-by-side-dismiss-message] .icon {
        block-size: 1rem;
        inline-size: 1rem;
      }

      .wagtail-side-by-side-preview-mode {
        overflow: hidden;
      }

      .wagtail-side-by-side-preview-mode .form-side {
        block-size: 100vh;
        inline-size: 100vw !important;
        inset: 0 !important;
        max-inline-size: none !important;
        min-inline-size: 0 !important;
        position: fixed !important;
        transform: none !important;
        transition: none !important;
        visibility: visible !important;
        z-index: 1000;
      }

      .wagtail-side-by-side-preview-mode .form-side__close-button,
      .wagtail-side-by-side-preview-mode .form-side__resize-grip-container,
      .wagtail-side-by-side-preview-mode .w-preview__sizes {
        display: none !important;
      }

      .wagtail-side-by-side-preview-mode [data-side-panel="preview"],
      .wagtail-side-by-side-preview-mode .w-preview,
      .wagtail-side-by-side-preview-mode .w-preview__area,
      .wagtail-side-by-side-preview-mode .w-preview__wrapper {
        block-size: 100%;
        min-block-size: 0;
      }

      .wagtail-side-by-side-preview-mode .w-preview,
      .wagtail-side-by-side-preview-mode .w-preview__area {
        display: flex;
        flex-direction: column;
      }

      .wagtail-side-by-side-preview-mode .w-preview__wrapper {
        flex: 1 1 auto;
        overflow: auto;
      }

      .wagtail-side-by-side-preview-mode .w-preview__iframe {
        min-block-size: 100%;
      }
    `;
    document.head.appendChild(style);
  }

  function getMarkerKey(element) {
    if (!element) {
      return null;
    }

    const namedElement = element.closest("[name]");
    if (namedElement && namedElement.name) {
      return namedElement.name;
    }

    const field = element.closest("[data-contentpath], [data-content-path]");
    if (field) {
      return field.dataset.contentpath || field.dataset.contentPath || null;
    }

    return null;
  }

  function getMarkerAnchorElement(element) {
    if (!element) {
      return null;
    }

    return element.closest(
      ".w-field, [data-contentpath], [data-content-path], .field, li",
    ) || element;
  }

  function getMarkers() {
    const elements = Array.from(
      document.querySelectorAll(
        "input[name], select[name], textarea[name], [contenteditable='true'][name], [data-contentpath], [data-content-path]",
      ),
    );
    const markers = new Map();

    for (const element of elements) {
      if (element.type === "hidden" || element.disabled) {
        continue;
      }

      const key = getMarkerKey(element);
      if (key && !markers.has(key)) {
        markers.set(key, getMarkerAnchorElement(element));
      }
    }

    return markers;
  }

  function getScrollContainer() {
    const candidates = [
      document.querySelector("#main"),
      document.querySelector(".content-wrapper"),
      document.scrollingElement,
    ].filter(Boolean);

    return candidates.find((element) => {
      return element.scrollHeight > element.clientHeight;
    }) || document.scrollingElement;
  }

  function getNearestVisibleMarker() {
    let bestMarker = null;
    let bestDistance = Infinity;
    const scrollContainer = getScrollContainer();
    const containerRect = scrollContainer === document.scrollingElement
      ? { top: 0, bottom: window.innerHeight }
      : scrollContainer.getBoundingClientRect();
    const viewportHeight = containerRect.bottom - containerRect.top;
    const viewportAnchor = containerRect.top + viewportHeight * 0.25;

    for (const [key, element] of getMarkers()) {
      const rect = element.getBoundingClientRect();
      if (rect.bottom < containerRect.top || rect.top > containerRect.bottom) {
        continue;
      }

      const distance = Math.abs(rect.top - viewportAnchor);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestMarker = { key, element };
      }
    }

    return bestMarker;
  }

  function installAura() {
    const canvas = document.createElement("canvas");
    canvas.className = "wagtail-side-by-side-aura";
    canvas.style.position = "fixed";
    canvas.style.inset = "0";
    canvas.style.zIndex = "0";
    canvas.style.pointerEvents = "none";
    document.body.appendChild(canvas);

    const context = canvas.getContext("2d");
    const state = {
      activeElement: null,
      alpha: 0,
      x: 0,
      y: 0,
      width: 0,
      targetX: 0,
      targetY: 0,
      targetWidth: 0,
      time: 0,
    };

    function resize() {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.floor(window.innerWidth * ratio);
      canvas.height = Math.floor(window.innerHeight * ratio);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    function setElement(element) {
      state.activeElement = element || null;
      if (element) {
        const rect = element.getBoundingClientRect();
        state.targetX = window.innerWidth / 2;
        state.targetY = rect.top + rect.height * 0.38;
        state.targetWidth = window.innerWidth * 1.2;
        if (!state.alpha) {
          state.x = state.targetX;
          state.y = state.targetY;
          state.width = state.targetWidth;
        }
      }
    }

    function getPalette() {
      const background = window.getComputedStyle(document.body).backgroundColor;
      const channels = background.match(/\d+(\.\d+)?/g) || ["255", "255", "255"];
      const red = Number(channels[0]);
      const green = Number(channels[1]);
      const blue = Number(channels[2]);
      const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
      const isDark = luminance < 0.45 || window.matchMedia("(prefers-color-scheme: dark)").matches;

      if (isDark) {
        return {
          core: "125, 211, 252",
          edge: "196, 181, 253",
          particleA: "103, 232, 249",
          particleB: "216, 180, 254",
          coreAlpha: 0.82,
          edgeAlpha: 0.5,
        };
      }

      return {
        core: "14, 165, 233",
        edge: "124, 58, 237",
        particleA: "14, 165, 233",
        particleB: "124, 58, 237",
        coreAlpha: 0.7,
        edgeAlpha: 0.36,
      };
    }

    function updateTarget() {
      if (!state.activeElement || !document.body.contains(state.activeElement)) {
        state.activeElement = null;
        return;
      }

      const rect = state.activeElement.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        state.activeElement = null;
        return;
      }

      state.targetX = window.innerWidth / 2;
      state.targetY = rect.top + rect.height * 0.38;
      state.targetWidth = window.innerWidth * 1.2;
    }

    function drawCenterWave(y, alpha, time) {
      const palette = getPalette();
      const amplitude = 3.5;
      const frequency = Math.PI / 120;
      const phase = time * 0.004;

      context.save();
      context.globalAlpha = 0.72 * alpha;
      context.strokeStyle = `rgba(${palette.core}, 0.86)`;
      context.lineWidth = 3.5;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.beginPath();

      for (let x = -8; x <= window.innerWidth + 8; x += 8) {
        const waveY = y + Math.sin(x * frequency + phase) * amplitude;
        if (x === -8) {
          context.moveTo(x, waveY);
        } else {
          context.lineTo(x, waveY);
        }
      }

      context.stroke();
      context.restore();
    }

    function drawBlob(x, y, width, alpha, pulse) {
      const palette = getPalette();
      const height = 52 + pulse * 7;
      const gradient = context.createLinearGradient(0, y - height, 0, y + height);
      gradient.addColorStop(0, `rgba(${palette.edge}, 0)`);
      gradient.addColorStop(0.5, `rgba(${palette.core}, ${0.24 * alpha})`);
      gradient.addColorStop(1, `rgba(${palette.edge}, 0)`);

      context.save();
      context.fillStyle = gradient;
      context.fillRect(0, y - height, window.innerWidth, height * 2);
      context.restore();

      drawCenterWave(y, alpha, state.time);
    }

    function drawParticles(x, y, width, alpha, time) {
      const palette = getPalette();
      context.save();
      context.globalAlpha = 0.5 * alpha;
      for (let index = 0; index < 13; index += 1) {
        const offset = (index / 13) * Math.PI * 2;
        const radius = width * (0.25 + (index % 3) * 0.08);
        const px = x + Math.cos(time * 0.0014 + offset) * radius;
        const py = y + Math.sin(time * 0.0018 + offset) * (18 + (index % 4) * 3);
        context.fillStyle = index % 2
          ? `rgba(${palette.particleB}, 0.85)`
          : `rgba(${palette.particleA}, 0.85)`;
        context.beginPath();
        context.arc(px, py, 1.8 + (index % 3) * 0.35, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    }

    function frame(time) {
      state.time = time;
      updateTarget();

      const targetAlpha = state.activeElement ? 1 : 0;
      state.alpha += (targetAlpha - state.alpha) * AURA_FADE_SPEED;
      state.x += (state.targetX - state.x) * 0.16;
      state.y += (state.targetY - state.y) * 0.16;
      state.width += (state.targetWidth - state.width) * 0.16;

      context.clearRect(0, 0, window.innerWidth, window.innerHeight);

      if (state.alpha > 0.01) {
        const pulse = Math.sin(time * 0.004);
        drawBlob(state.x, state.y, state.width, state.alpha, pulse);
        drawParticles(state.x, state.y, state.width, state.alpha, time);
      }

      window.requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener("resize", resize);
    window.requestAnimationFrame(frame);

    return {
      showForMarker(key) {
        setElement(getMarkers().get(key));
      },
      showForElement(element) {
        setElement(getMarkerAnchorElement(element));
      },
      clear() {
        setElement(null);
      },
    };
  }

  function installScrollSync(session) {
    if (session.meta.role !== "edit") {
      return;
    }

    let scrollTimer = null;
    let suppressUntil = 0;
    let lastBroadcastSignature = null;
    const scrollContainer = getScrollContainer();
    const aura = installAura();

    function broadcastMarker(key, anchorY, force) {
      if (!key || Date.now() < suppressUntil) {
        return;
      }

      aura.showForMarker(key);
      const markerAnchorY = Number.isFinite(anchorY)
        ? anchorY
        : getMarkers().get(key)?.getBoundingClientRect().top;
      const signature = `${key}:${Math.round(markerAnchorY || 0)}`;

      if (!force && signature === lastBroadcastSignature) {
        return;
      }

      lastBroadcastSignature = signature;
      session.channel.postMessage({
        type: "marker:active",
        marker: {
          key,
          anchorY: markerAnchorY,
          windowId: session.meta.windowId,
          pageId: session.meta.pageId,
        },
      });
    }

    function alignToMarker(markerData) {
      const key = typeof markerData === "string" ? markerData : markerData.key;
      const anchorY = typeof markerData === "string" ? null : markerData.anchorY;
      const marker = getMarkers().get(key);
      if (!marker) {
        aura.clear();
        return;
      }

      aura.showForMarker(key);
      suppressUntil = Date.now() + SCROLL_SUPPRESS_MS;
      const rect = marker.getBoundingClientRect();
      const targetAnchorY = Number.isFinite(anchorY) ? anchorY : window.innerHeight * 0.25;
      const currentScrollTop = scrollContainer === document.scrollingElement
        ? window.scrollY
        : scrollContainer.scrollTop;
      const targetY = currentScrollTop + rect.top - targetAnchorY;
      scrollContainer.scrollTo({
        top: Math.max(0, targetY),
        behavior: "smooth",
      });
    }

    document.addEventListener("focusin", (event) => {
      const key = getMarkerKey(event.target);
      const anchorElement = getMarkerAnchorElement(event.target);
      if (!key || !anchorElement) {
        return;
      }

      aura.showForElement(anchorElement);
      broadcastMarker(key, anchorElement.getBoundingClientRect().top, true);
    });

    scrollContainer.addEventListener(
      "scroll",
      () => {
        if (Date.now() < suppressUntil) {
          return;
        }

        window.clearTimeout(scrollTimer);
        scrollTimer = window.setTimeout(() => {
          const marker = getNearestVisibleMarker();
          if (marker) {
            broadcastMarker(marker.key, marker.element.getBoundingClientRect().top, false);
          }
        }, SCROLL_SYNC_DEBOUNCE);
      },
      { passive: true },
    );

    session.alignToMarker = alignToMarker;
    session.getMarkers = () => Array.from(getMarkers().keys());
    session.getScrollContainer = getScrollContainer;
  }

  function getEditTabsRoot() {
    return Array.from(document.querySelectorAll('[data-controller~="w-tabs"]'))
      .find((element) => !element.closest("[data-panel]")) || null;
  }

  function getTabId(tab) {
    const controls = tab.getAttribute("aria-controls");
    if (controls) {
      return controls;
    }

    const href = tab.getAttribute("href") || "";
    const hashIndex = href.indexOf("#");
    return hashIndex === -1 ? null : href.slice(hashIndex + 1);
  }

  function getActiveTabId() {
    const tabsRoot = getEditTabsRoot();
    const activeTab = tabsRoot?.querySelector('[role="tab"][aria-selected="true"]');
    return activeTab ? getTabId(activeTab) : null;
  }

  function installTabSync(session) {
    if (session.meta.role !== "edit") {
      return;
    }

    let suppressNextChange = false;

    function postActiveTab() {
      if (suppressNextChange) {
        return;
      }

      window.parent.postMessage({
        wagtailSideBySide: true,
        type: "tab:active",
        paneId: session.meta.paneId,
        pageId: session.meta.pageId,
        tabId: getActiveTabId(),
      }, window.location.origin);
    }

    function selectTab(tabId) {
      const tabsRoot = getEditTabsRoot();
      const tab = Array.from(tabsRoot?.querySelectorAll('[role="tab"]') || [])
        .find((candidate) => getTabId(candidate) === tabId);
      if (!tab || tab.getAttribute("aria-selected") === "true") {
        return;
      }

      suppressNextChange = true;
      tab.click();
      window.setTimeout(() => {
        suppressNextChange = false;
      }, 100);
    }

    document.addEventListener("w-tabs:changed", postActiveTab);

    session.selectTab = selectTab;
  }

  function getDirectInputValue(element, nameSuffix) {
    return Array.from(element.children)
      .find((child) => {
        return child.matches?.("input") && child.name?.endsWith(nameSuffix);
      })?.value || "";
  }

  function getStreamFieldChildPath(child) {
    const children = [];
    let current = child;
    while (current) {
      children.unshift(current);
      current = current.parentElement?.closest("[data-streamfield-child]");
    }

    return children.map((streamChild) => {
      const siblings = Array.from(streamChild.parentElement?.children || [])
        .filter((element) => element.matches?.("[data-streamfield-child]"));
      const type = getDirectInputValue(streamChild, "-type") || "block";
      return `${type}:${Math.max(0, siblings.indexOf(streamChild))}`;
    }).join("/");
  }

  function normalizePanelId(panelId) {
    return panelId
      .replace(/block-[0-9a-f-]{36}/gi, "block-{id}")
      .replace(/inline_child_[^-\s]+/g, "inline_child-{id}");
  }

  function getPanelSyncKey(toggle) {
    const panelId = toggle?.getAttribute("aria-controls");
    if (!panelId) {
      return null;
    }

    const streamChild = toggle.closest("[data-streamfield-child]");
    if (!streamChild) {
      return `panel:${panelId}`;
    }

    return `stream:${getStreamFieldChildPath(streamChild)}:${normalizePanelId(panelId)}`;
  }

  function getPanelToggle(panelKey) {
    if (!panelKey) {
      return null;
    }

    return Array.from(document.querySelectorAll(
      '[data-panel-toggle], .w-panel__toggle, [data-streamfield-action="SETTINGS"]',
    ))
      .find((toggle) => getPanelSyncKey(toggle) === panelKey) || null;
  }

  function getPanelToggleFromEvent(event) {
    return event.target.closest(
      '[data-panel-toggle], .w-panel__toggle, [data-streamfield-action="SETTINGS"]',
    );
  }

  function installPanelSync(session) {
    if (session.meta.role !== "edit") {
      return;
    }

    const pendingPanelStates = {};
    let suppressNextToggle = false;

    function postPanelToggle(event) {
      if (suppressNextToggle) {
        return;
      }

      const toggle = getPanelToggleFromEvent(event);
      const panelKey = getPanelSyncKey(toggle);
      if (!panelKey) {
        return;
      }

      window.parent.postMessage({
        wagtailSideBySide: true,
        type: "panel:toggle",
        paneId: session.meta.paneId,
        pageId: session.meta.pageId,
        panelKey,
        expanded: Boolean(event.detail?.expanded),
      }, window.location.origin);
    }

    function setPanel(panelKey, expanded) {
      const toggle = getPanelToggle(panelKey);
      if (!toggle) {
        pendingPanelStates[panelKey] = expanded;
        return;
      }

      delete pendingPanelStates[panelKey];
      if (toggle.getAttribute("aria-expanded") === String(expanded)) {
        return;
      }

      suppressNextToggle = true;
      toggle.click();
      window.setTimeout(() => {
        suppressNextToggle = false;
      }, 100);
    }

    function syncPanels(panels) {
      if (!panels || typeof panels !== "object") {
        return;
      }

      for (const [panelKey, expanded] of Object.entries(panels)) {
        setPanel(panelKey, expanded);
      }
    }

    function applyPendingPanelState(event) {
      const toggle = getPanelToggleFromEvent(event);
      const panelKey = getPanelSyncKey(toggle);
      if (
        !panelKey
        || !Object.prototype.hasOwnProperty.call(pendingPanelStates, panelKey)
      ) {
        return;
      }

      setPanel(panelKey, pendingPanelStates[panelKey]);
    }

    document.addEventListener("wagtail:panel-toggle", postPanelToggle);
    document.addEventListener("wagtail:panel-init", applyPendingPanelState);

    session.setPanel = setPanel;
    session.syncPanels = syncPanels;
  }

  function installMinimapSync(session) {
    if (session.meta.role !== "edit") {
      return;
    }

    let suppressNextToggle = false;

    function getToggle() {
      return document.getElementById("w-minimap-toggle");
    }

    function postMinimapToggle() {
      if (suppressNextToggle) {
        return;
      }

      window.setTimeout(() => {
        const toggle = getToggle();
        if (!toggle) {
          return;
        }

        window.parent.postMessage({
          wagtailSideBySide: true,
          type: "minimap:toggle",
          paneId: session.meta.paneId,
          pageId: session.meta.pageId,
          expanded: toggle.getAttribute("aria-expanded") === "true",
        }, window.location.origin);
      }, 0);
    }

    function setMinimap(expanded) {
      const toggle = getToggle();
      if (!toggle || toggle.getAttribute("aria-expanded") === String(expanded)) {
        return;
      }

      suppressNextToggle = true;
      toggle.click();
      window.setTimeout(() => {
        suppressNextToggle = false;
      }, 100);
    }

    document.addEventListener("click", (event) => {
      if (event.target.closest("#w-minimap-toggle")) {
        postMinimapToggle();
      }
    });

    session.setMinimap = setMinimap;
  }

  function getSidePanel(name) {
    return document.querySelector(`[data-side-panel="${name}"]`);
  }

  function getSidePanelToggle(name) {
    return document.querySelector(`[data-side-panel-toggle="${name}"]`);
  }

  function escapeSelectorValue(value) {
    if (window.CSS?.escape) {
      return window.CSS.escape(value);
    }

    return String(value).replace(/["\\]/g, "\\$&");
  }

  function openPreviewPanel() {
    const panel = getSidePanel("preview");
    if (!panel) {
      return false;
    }

    if (panel.hidden) {
      panel.dispatchEvent(new CustomEvent("open"));
    }

    if (panel.hidden) {
      getSidePanelToggle("preview")?.click();
    }

    return !panel.hidden;
  }

  function closeSidePanel() {
    const closeButton = document.querySelector("[data-form-side-close-button]");
    if (closeButton && document.body.classList.contains("side-panel-open")) {
      closeButton.click();
    }
  }

  function selectPreviewSize(size) {
    if (!size) {
      return;
    }

    const input = document.querySelector(
      `[data-w-preview-target="size"][value="${escapeSelectorValue(size)}"]`,
    );
    if (!input || input.checked) {
      return;
    }

    input.click();
  }

  function clearPreviewEnsureTimer() {
    window.clearTimeout(previewEnsureTimer);
    previewEnsureTimer = null;
  }

  function getPreviewElement() {
    return document.querySelector("[data-controller~='w-preview']");
  }

  function getPreviewController() {
    const previewElement = getPreviewElement();
    const app = window.wagtail?.app;
    if (!previewElement || !app?.getControllerForElementAndIdentifier) {
      return null;
    }

    return app.getControllerForElementAndIdentifier(previewElement, "w-preview");
  }

  function getPreviewErrorClass(previewElement) {
    return previewElement?.dataset.wPreviewHasErrorsClass || "w-preview--has-errors";
  }

  function getPreviewProxyClass(previewElement) {
    return previewElement?.dataset.wPreviewProxyClass || "w-preview__proxy";
  }

  function previewNeedsRefresh(controller) {
    const previewElement = getPreviewElement();
    const previewIframe = previewElement?.querySelector(
      "[data-w-preview-target~='iframe']",
    );
    if (!previewElement || !previewIframe) {
      return true;
    }

    return (
      !controller.ready
      || controller.staleValue
      || previewElement.classList.contains(getPreviewErrorClass(previewElement))
      || !previewIframe?.getAttribute("src")
      || previewIframe.classList.contains(getPreviewProxyClass(previewElement))
    );
  }

  function ensurePreviewReady(size, retriesLeft = PREVIEW_ENSURE_RETRIES) {
    clearPreviewEnsureTimer();
    selectPreviewSize(size);

    const controller = getPreviewController();
    if (!controller) {
      if (retriesLeft > 0) {
        previewEnsureTimer = window.setTimeout(() => {
          ensurePreviewReady(size, retriesLeft - 1);
        }, PREVIEW_ENSURE_DELAY);
      }
      return;
    }

    if (controller.updatePromise) {
      if (retriesLeft > 0) {
        previewEnsureTimer = window.setTimeout(() => {
          ensurePreviewReady(size, retriesLeft - 1);
        }, PREVIEW_ENSURE_DELAY);
      }
      return;
    }

    if (
      typeof controller.setPreviewData !== "function"
      || !previewNeedsRefresh(controller)
    ) {
      return;
    }

    controller.setPreviewData().catch(() => {
      // Wagtail's preview controller handles the visible error state.
    });
  }

  function setViewMode(message) {
    if (message.mode === "edit") {
      clearPreviewEnsureTimer();
      document.body.classList.remove("wagtail-side-by-side-preview-mode");
      closeSidePanel();
      return;
    }

    if (message.mode !== "preview" || !openPreviewPanel()) {
      document.body.classList.remove("wagtail-side-by-side-preview-mode");
      return;
    }

    document.body.classList.add("wagtail-side-by-side-preview-mode");
    window.setTimeout(() => {
      ensurePreviewReady(message.size);
    }, 0);
  }

  function createBeforeUnloadEvent() {
    try {
      return new BeforeUnloadEvent("beforeunload", { cancelable: true });
    } catch (error) {
      return new Event("beforeunload", { cancelable: true });
    }
  }

  function getEditForms() {
    return Array.from(document.querySelectorAll("[data-edit-form]"));
  }

  function getEmbeddedEditReturnUrl(session) {
    const params = new URLSearchParams({
      side_by_side: "1",
      embedded: "1",
      origin_page: session.meta.originPageId,
      pane: session.meta.paneId,
    });

    if (session.meta.sessionId) {
      params.set("session", session.meta.sessionId);
    }

    if (session.meta.slot) {
      params.set("slot", session.meta.slot);
    }

    for (const pageId of session.meta.openPageIds) {
      params.append("open_pages", pageId);
    }

    return `${window.location.pathname}?${params.toString()}`;
  }

  function setHiddenInput(form, name, value) {
    let input = form.querySelector(`input[type="hidden"][name="${name}"]`);
    if (!input) {
      input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      form.appendChild(input);
    }
    input.value = value;
  }

  function installEmbeddedEditRedirect(session) {
    const returnUrl = getEmbeddedEditReturnUrl(session);
    getEditForms().forEach((form) => {
      form.addEventListener("submit", () => {
        setHiddenInput(form, "wagtail_side_by_side", "1");
        setHiddenInput(form, "wagtail_side_by_side_next", returnUrl);
      }, true);
    });
  }

  function getComparableFormData(form) {
    const formData = new FormData(form);
    [
      "csrfmiddlewaretoken",
      "loaded_revision_id",
      "loaded_revision_created_at",
      "next",
      "wagtail_side_by_side",
      "wagtail_side_by_side_next",
    ].forEach((key) => formData.delete(key));

    for (const key of [...formData.keys()]) {
      const value = formData.get(key);
      if (key.startsWith("comments-")) {
        formData.delete(key);
      } else if (value instanceof File) {
        const files = formData.getAll(key).flatMap((file) => [
          ["name", file.name],
          ["size", `${file.size}`],
          ["type", file.type],
        ]);
        formData.set(key, new URLSearchParams(files).toString());
      }
    }

    return new URLSearchParams(formData).toString();
  }

  function installCloseDirtyCheck(session) {
    session.closeDirtyCheck = {
      baselineByForm: new WeakMap(),
      userInteracted: false,
    };

    const setBaselines = () => {
      getEditForms().forEach((form) => {
        if (!session.closeDirtyCheck.baselineByForm.has(form)) {
          session.closeDirtyCheck.baselineByForm.set(
            form,
            getComparableFormData(form),
          );
        }
      });
    };

    setBaselines();

    document.addEventListener("w-unsaved:watch-edits", (event) => {
      const form = event.target?.closest?.("[data-edit-form]");
      const initialFormData = event.detail?.initialFormData;
      if (
        form
        && typeof initialFormData === "string"
        && !session.closeDirtyCheck.userInteracted
      ) {
        session.closeDirtyCheck.baselineByForm.set(form, initialFormData);
      }
    });

    ["input", "change"].forEach((eventName) => {
      document.addEventListener(eventName, (event) => {
        if (event.target?.closest?.("[data-edit-form]")) {
          session.closeDirtyCheck.userInteracted = true;
        }
      }, true);
    });
  }

  function hasCloseDirtyCheckEdits(session) {
    const dirtyCheck = session.closeDirtyCheck;
    if (!dirtyCheck) {
      return false;
    }

    return getEditForms().some((form) => {
      if (!dirtyCheck.baselineByForm.has(form)) {
        dirtyCheck.baselineByForm.set(form, getComparableFormData(form));
        return false;
      }

      return dirtyCheck.baselineByForm.get(form) !== getComparableFormData(form);
    });
  }

  function getUnsavedControllers() {
    const app = window.wagtail?.app;
    if (!app?.getControllerForElementAndIdentifier) {
      return [];
    }

    return Array.from(document.querySelectorAll('[data-controller~="w-unsaved"]'))
      .map((element) => (
        app.getControllerForElementAndIdentifier(element, "w-unsaved")
      ))
      .filter(Boolean);
  }

  function hasUnsavedControllerEdits() {
    const controllers = getUnsavedControllers();
    if (!controllers.length) {
      return false;
    }

    return controllers.some((controller) => {
      if (typeof controller.hasChanges === "function") {
        controller.hasChanges();
      }

      if (controller.forceValue || controller.hasEditsValue) {
        return true;
      }

      if (
        controller.initialFormData
        && typeof controller.formData === "string"
      ) {
        return controller.initialFormData !== controller.formData;
      }

      return false;
    });
  }

  function shouldConfirmClose(session) {
    if (hasCloseDirtyCheckEdits(session)) {
      return true;
    }

    if (hasUnsavedControllerEdits()) {
      return true;
    }

    const event = createBeforeUnloadEvent();
    window.dispatchEvent(event);
    return event.defaultPrevented
      || (
        event.returnValue !== undefined
        && event.returnValue !== null
        && event.returnValue !== ""
        && event.returnValue !== true
      );
  }

  function confirmClose(session, message) {
    return !(
      shouldConfirmClose(session)
      && !window.confirm(message)
    );
  }

  function postToParent(message) {
    window.parent.postMessage({
      wagtailSideBySide: true,
      ...message,
    }, window.location.origin);
  }

  function confirmPaneClose(session) {
    if (!confirmClose(
      session,
      "You have unsaved changes. Close this pane and lose those changes?",
    )) {
      return;
    }

    postToParent({
      type: "pane:close-confirmed",
      paneId: session.meta.paneId,
    });
  }

  function confirmSessionReturn(session, requestId) {
    const confirmed = confirmClose(
      session,
      "You have unsaved changes. Leave Side-by-Side and lose those changes?",
    );
    postToParent({
      type: confirmed ? "session:return-confirmed" : "session:return-canceled",
      paneId: session.meta.paneId,
      requestId,
    });
  }

  function clearWagtailMessages() {
    document.dispatchEvent(new CustomEvent("w-messages:clear", {
      bubbles: true,
      cancelable: false,
    }));
  }

  function getMessageList() {
    return document.querySelector(".messages [data-w-messages-target='container']");
  }

  function isDismissibleMessage(message) {
    return (
      message.classList.contains("success")
      || message.classList.contains("warning")
    );
  }

  function createMessageDismissButton() {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", "Dismiss message");
    button.setAttribute("data-side-by-side-dismiss-message", "true");
    button.innerHTML = `
      <svg class="icon icon-cross" aria-hidden="true">
        <use href="#icon-cross"></use>
      </svg>
    `;
    return button;
  }

  function dismissMessage(message) {
    const messageList = getMessageList();
    message.remove();

    if (!messageList || !messageList.children.length) {
      clearWagtailMessages();
    }
  }

  function installMessageDismissal(session) {
    if (session.meta.role !== "edit") {
      return;
    }

    const messageList = getMessageList();
    if (!messageList) {
      return;
    }

    function addDismissButton(message) {
      if (
        !isDismissibleMessage(message)
        || message.querySelector("[data-side-by-side-dismiss-message]")
      ) {
        return;
      }

      const button = createMessageDismissButton();
      button.addEventListener("click", () => {
        dismissMessage(message);
      });
      message.appendChild(button);
    }

    function addDismissButtons() {
      Array.from(messageList.children).forEach((message) => {
        if (message instanceof HTMLElement) {
          addDismissButton(message);
        }
      });
    }

    addDismissButtons();

    const observer = new MutationObserver(addDismissButtons);
    observer.observe(messageList, {
      childList: true,
      subtree: true,
    });
  }

  function startEmbeddedSession(params) {
    const meta = {
      embedded: true,
      sessionId: params.get("session") || "embedded",
      windowId: getEmbeddedWindowId(params),
      paneId: params.get("pane"),
      role: getRole(),
      pageId: getPageIdFromPath(),
      originPageId: params.get("origin_page"),
      openPageIds: params.getAll("open_pages"),
      slot: params.get("slot"),
    };

    window.wagtailSideBySideSession = {
      channel: {
        postMessage(message) {
          if (message.type !== "marker:active") {
            return;
          }

          window.parent.postMessage({
            wagtailSideBySide: true,
            type: "field:active",
            paneId: meta.paneId,
            marker: message.marker,
          }, window.location.origin);
        },
      },
      meta,
      getParticipants() {
        return [];
      },
    };

    if (meta.role === "edit") {
      document.body.classList.add("wagtail-side-by-side-mode");
      injectBaseStyles();
      installMessageDismissal(window.wagtailSideBySideSession);
      installEmbeddedEditRedirect(window.wagtailSideBySideSession);
      installCloseDirtyCheck(window.wagtailSideBySideSession);
      installTabSync(window.wagtailSideBySideSession);
      installPanelSync(window.wagtailSideBySideSession);
      installMinimapSync(window.wagtailSideBySideSession);
      installScrollSync(window.wagtailSideBySideSession);
    }

    window.addEventListener("message", (event) => {
      if (event.origin !== window.location.origin) {
        return;
      }

      const message = event.data || {};
      if (
        message.wagtailSideBySide
        && message.type === "field:align"
        && window.wagtailSideBySideSession.alignToMarker
      ) {
        window.wagtailSideBySideSession.alignToMarker(message.marker);
      }

      if (
        message.wagtailSideBySide
        && message.type === "tab:select"
        && window.wagtailSideBySideSession.selectTab
      ) {
        window.wagtailSideBySideSession.selectTab(message.tabId);
      }

      if (
        message.wagtailSideBySide
        && message.type === "panel:set"
        && window.wagtailSideBySideSession.setPanel
      ) {
        window.wagtailSideBySideSession.setPanel(
          message.panelKey || message.panelId,
          message.expanded,
        );
      }

      if (
        message.wagtailSideBySide
        && message.type === "panel:sync"
        && window.wagtailSideBySideSession.syncPanels
      ) {
        window.wagtailSideBySideSession.syncPanels(message.panels);
      }

      if (
        message.wagtailSideBySide
        && message.type === "minimap:set"
        && window.wagtailSideBySideSession.setMinimap
      ) {
        window.wagtailSideBySideSession.setMinimap(message.expanded);
      }

      if (
        message.wagtailSideBySide
        && message.type === "view:set"
      ) {
        setViewMode(message);
      }

      if (
        message.wagtailSideBySide
        && message.type === "pane:request-close"
      ) {
        confirmPaneClose(window.wagtailSideBySideSession);
      }

      if (
        message.wagtailSideBySide
        && message.type === "session:request-return"
      ) {
        confirmSessionReturn(
          window.wagtailSideBySideSession,
          message.requestId,
        );
      }
    });
  }

  function startSession() {
    const params = getParams();
    if (params.get("side_by_side") !== "1") {
      return;
    }

    if (isEmbedded()) {
      startEmbeddedSession(params);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startSession);
  } else {
    startSession();
  }
})();
