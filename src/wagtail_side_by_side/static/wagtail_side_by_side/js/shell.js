(function () {
  function getShell() {
    return document.querySelector("[data-side-by-side-shell]");
  }

  function getPanesElement(shell) {
    return shell.querySelector("[data-side-by-side-panes]");
  }

  function getPanes(shell) {
    return Array.from(shell.querySelectorAll("[data-side-by-side-pane]"));
  }

  function getEditPanes(shell) {
    return getPanes(shell).filter((pane) => pane.dataset.paneType === "edit");
  }

  function getOpenPageIds(shell) {
    return getEditPanes(shell)
      .filter((pane) => pane.dataset.pageId)
      .map((pane) => pane.dataset.pageId);
  }

  function getTranslationPageIds(shell) {
    return (shell.dataset.translationPageIds || "")
      .split(",")
      .filter(Boolean);
  }

  function updateAddTranslationButton(shell) {
    const button = shell.querySelector("[data-side-by-side-add-translation]");
    if (!button) {
      return;
    }

    const openPageIds = new Set(getOpenPageIds(shell));
    const translationPageIds = getTranslationPageIds(shell);
    button.disabled = translationPageIds.length > 0
      && translationPageIds.every((pageId) => openPageIds.has(pageId));
  }

  function updateViewModeButtons(shell, viewMode) {
    for (const button of shell.querySelectorAll("[data-side-by-side-view-mode]")) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.sideBySideViewMode === viewMode),
      );
    }
  }

  function getAvailableViewModes(shell) {
    return new Set(
      Array.from(shell.querySelectorAll("[data-side-by-side-view-mode]"))
        .map((button) => button.dataset.sideBySideViewMode)
        .filter(Boolean),
    );
  }

  function viewModeFromUrlValue(value) {
    if (value?.startsWith("preview-")) {
      return `preview:${value.slice("preview-".length)}`;
    }
    return value;
  }

  function viewModeToUrlValue(viewMode) {
    if (viewMode?.startsWith("preview:")) {
      return `preview-${viewMode.slice("preview:".length)}`;
    }
    return viewMode || "edit";
  }

  function encodeReadableQueryValue(value) {
    return encodeURIComponent(value).replace(/%2F/g, "/");
  }

  function getInitialViewMode(shell) {
    const viewMode = viewModeFromUrlValue(
      new URLSearchParams(window.location.search).get("view"),
    );
    if (getAvailableViewModes(shell).has(viewMode)) {
      return viewMode;
    }
    return "edit";
  }

  function updateUrlState(shell, state) {
    if (!window.history?.replaceState) {
      return;
    }

    const url = new URL(window.location.href);
    const params = [];
    const nextUrl = url.searchParams.get("next");
    if (nextUrl) {
      params.push(["next", nextUrl]);
    }

    for (const pageId of getOpenPageIds(shell)) {
      params.push(["page", pageId]);
    }
    params.push(["view", viewModeToUrlValue(state.viewMode)]);

    const search = params
      .map(([key, value]) => {
        return `${encodeURIComponent(key)}=${encodeReadableQueryValue(value)}`;
      })
      .join("&");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${search ? `?${search}` : ""}${url.hash}`,
    );
  }

  function sendToEditFrame(frameWindow, payload) {
    if (!frameWindow) {
      return;
    }
    frameWindow.postMessage({
      wagtailSideBySide: true,
      ...payload,
    }, window.location.origin);
  }

  function getNextPaneId(shell) {
    return `pane-${getPanes(shell).length}`;
  }

  function withShellParams(url, paneId, openPageIds) {
    const nextUrl = new URL(url, window.location.origin);
    nextUrl.searchParams.set("side_by_side", "1");
    nextUrl.searchParams.set("embedded", "1");
    nextUrl.searchParams.set("pane", paneId);
    nextUrl.searchParams.delete("open_pages");
    for (const pageId of openPageIds) {
      nextUrl.searchParams.append("open_pages", pageId);
    }
    return nextUrl.toString();
  }

  function getChooseUrl(shell) {
    return withShellParams(shell.dataset.chooseUrl, "chooser", getOpenPageIds(shell));
  }

  function removePane(shell, state, pane) {
    if (!pane) {
      return;
    }
    pane.remove();
    updateChooserUrl(shell);
    updateAddTranslationButton(shell);
    updateUrlState(shell, state);
  }

  function updateChooserUrl(shell) {
    const chooser = shell.querySelector("[data-pane-type='chooser'] iframe");
    if (chooser) {
      chooser.src = getChooseUrl(shell);
    }
  }

  function requestRemovePane(shell, state, pane) {
    if (!pane) {
      return;
    }

    if (pane.dataset.paneType !== "edit") {
      removePane(shell, state, pane);
      return;
    }

    const frame = pane.querySelector("iframe");
    if (!frame?.contentWindow) {
      removePane(shell, state, pane);
      return;
    }

    sendToEditFrame(frame.contentWindow, {
      type: "pane:request-close",
    });
  }

  function makeRequestId() {
    if (window.crypto?.randomUUID) {
      return window.crypto.randomUUID();
    }
    return `return-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  function navigateToNextUrl(shell) {
    const nextUrl = shell.dataset.nextUrl;
    if (nextUrl) {
      window.location.href = nextUrl;
    }
  }

  function requestNextReturnConfirmation(shell, state) {
    const request = state.returnRequest;
    if (!request) {
      return;
    }

    while (request.index < request.panes.length) {
      const pane = request.panes[request.index];
      if (!pane.isConnected) {
        request.index += 1;
        continue;
      }

      const frame = pane.querySelector("iframe");
      if (!frame?.contentWindow) {
        request.index += 1;
        continue;
      }

      sendToEditFrame(frame.contentWindow, {
        type: "session:request-return",
        requestId: request.id,
      });
      return;
    }

    state.returnRequest = null;
    navigateToNextUrl(shell);
  }

  function requestReturn(shell, state) {
    if (state.returnRequest) {
      return;
    }

    state.returnRequest = {
      id: makeRequestId(),
      index: 0,
      panes: getEditPanes(shell),
    };
    requestNextReturnConfirmation(shell, state);
  }

  function createPane({ paneId, pageId, title, url }) {
    const pane = document.createElement("section");
    pane.className = "wagtail-side-by-side-shell__pane";
    pane.dataset.sideBySidePane = "";
    pane.dataset.paneId = paneId;
    pane.dataset.paneType = "edit";
    pane.dataset.pageId = pageId;
    pane.innerHTML = `
      <div class="wagtail-side-by-side-shell__pane-header">
        <span class="wagtail-side-by-side-shell__pane-title"></span>
        <button class="button button-small button-secondary" type="button" data-side-by-side-close-pane>Close</button>
      </div>
      <iframe class="wagtail-side-by-side-shell__frame"></iframe>
    `;

    pane.querySelector(".wagtail-side-by-side-shell__pane-title").textContent = title;
    const frame = pane.querySelector("iframe");
    frame.title = title;
    frame.src = url;
    return pane;
  }

  function ensureChooserPane(shell) {
    const existing = shell.querySelector("[data-pane-type='chooser']");
    if (existing) {
      updateChooserUrl(shell);
      return existing;
    }

    const pane = document.createElement("section");
    pane.className = "wagtail-side-by-side-shell__pane";
    pane.dataset.sideBySidePane = "";
    pane.dataset.paneId = "chooser";
    pane.dataset.paneType = "chooser";
    pane.innerHTML = `
      <div class="wagtail-side-by-side-shell__pane-header">
        <span class="wagtail-side-by-side-shell__pane-title">Choose a translation</span>
        <button class="button button-small button-secondary" type="button" data-side-by-side-close-pane>Close</button>
      </div>
      <iframe class="wagtail-side-by-side-shell__frame" title="Choose a translation"></iframe>
    `;
    pane.querySelector("iframe").src = getChooseUrl(shell);
    getPanesElement(shell).appendChild(pane);
    return pane;
  }

  function sendShellStateToFrame(frameWindow, state) {
    sendToEditFrame(frameWindow, getViewModePayload(state.viewMode));

    if (state.activeTabId) {
      sendToEditFrame(frameWindow, {
        type: "tab:select",
        tabId: state.activeTabId,
      });
    }

    if (Object.keys(state.panels).length) {
      sendToEditFrame(frameWindow, {
        type: "panel:sync",
        panels: state.panels,
      });
    }

    if (state.minimapExpanded !== null) {
      sendToEditFrame(frameWindow, {
        type: "minimap:set",
        expanded: state.minimapExpanded,
      });
    }
  }

  function bindPaneFrameStateSync(pane, state) {
    const frame = pane.querySelector("iframe");
    if (!frame || frame.dataset.sideBySideStateSync === "true") {
      return;
    }

    frame.dataset.sideBySideStateSync = "true";
    frame.addEventListener("load", () => {
      sendShellStateToFrame(frame.contentWindow, state);
    });
  }

  function getViewModePayload(viewMode) {
    if (viewMode?.startsWith("preview:")) {
      return {
        type: "view:set",
        mode: "preview",
        size: viewMode.slice("preview:".length),
      };
    }

    return {
      type: "view:set",
      mode: "edit",
    };
  }

  function openTranslation(shell, state, detail) {
    if (!detail || !detail.url || !detail.pageId) {
      return;
    }

    const existing = shell.querySelector(`[data-pane-type='edit'][data-page-id='${detail.pageId}']`);
    if (existing) {
      existing.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      return;
    }

    const paneId = getNextPaneId(shell);
    const openPageIds = [...getOpenPageIds(shell), detail.pageId];
    const pane = createPane({
      paneId,
      pageId: detail.pageId,
      title: detail.title || "Translation",
      url: withShellParams(detail.url, paneId, openPageIds),
    });
    bindPaneFrameStateSync(pane, state);
    const chooser = shell.querySelector("[data-pane-type='chooser']");
    if (chooser) {
      chooser.replaceWith(pane);
    } else {
      getPanesElement(shell).appendChild(pane);
    }
    updateAddTranslationButton(shell);
    updateUrlState(shell, state);
  }

  function getPaneByFrame(shell, frameWindow) {
    return getPanes(shell).find((pane) => {
      return pane.querySelector("iframe")?.contentWindow === frameWindow;
    });
  }

  function forwardToEditPanes(shell, sourceWindow, payload) {
    for (const pane of getPanes(shell)) {
      if (pane.dataset.paneType !== "edit") {
        continue;
      }
      const frame = pane.querySelector("iframe");
      if (!frame || frame.contentWindow === sourceWindow) {
        continue;
      }
      sendToEditFrame(frame.contentWindow, payload);
    }
  }

  function setActiveTab(shell, state, tabId, sourceWindow) {
    if (!tabId || state.activeTabId === tabId) {
      return;
    }

    state.activeTabId = tabId;
    forwardToEditPanes(shell, sourceWindow, {
      type: "tab:select",
      tabId,
    });
  }

  function setPanelState(shell, state, panelKey, expanded, sourceWindow) {
    if (!panelKey || typeof expanded !== "boolean") {
      return;
    }

    state.panels[panelKey] = expanded;
    forwardToEditPanes(shell, sourceWindow, {
      type: "panel:set",
      panelKey,
      expanded,
    });
  }

  function setMinimapState(shell, state, expanded, sourceWindow) {
    if (typeof expanded !== "boolean") {
      return;
    }

    state.minimapExpanded = expanded;
    forwardToEditPanes(shell, sourceWindow, {
      type: "minimap:set",
      expanded,
    });
  }

  function setViewMode(shell, state, viewMode) {
    if (!viewMode || state.viewMode === viewMode) {
      return;
    }

    state.viewMode = viewMode;
    updateViewModeButtons(shell, viewMode);
    updateUrlState(shell, state);
    forwardToEditPanes(shell, null, getViewModePayload(viewMode));
  }

  function startShell() {
    const shell = getShell();
    if (!shell) {
      return;
    }

    const state = {
      activeTabId: null,
      minimapExpanded: null,
      panels: {},
      returnRequest: null,
      viewMode: getInitialViewMode(shell),
    };

    updateViewModeButtons(shell, state.viewMode);
    updateAddTranslationButton(shell);
    updateUrlState(shell, state);

    for (const pane of getEditPanes(shell)) {
      bindPaneFrameStateSync(pane, state);
    }

    document.addEventListener("click", (event) => {
      const back = event.target.closest("[data-side-by-side-back]");
      if (back) {
        requestReturn(shell, state);
        return;
      }

      const viewModeButton = event.target.closest("[data-side-by-side-view-mode]");
      if (viewModeButton) {
        setViewMode(shell, state, viewModeButton.dataset.sideBySideViewMode);
        return;
      }

      const add = event.target.closest("[data-side-by-side-add-translation]");
      if (add) {
        if (add.disabled) {
          return;
        }
        ensureChooserPane(shell);
        return;
      }

      const close = event.target.closest("[data-side-by-side-close-pane]");
      if (close) {
        requestRemovePane(shell, state, close.closest("[data-side-by-side-pane]"));
      }
    });

    window.addEventListener("message", (event) => {
      if (event.origin !== window.location.origin) {
        return;
      }

      const message = event.data || {};
      if (!message.wagtailSideBySide) {
        return;
      }

      if (message.type === "translation:open") {
        openTranslation(shell, state, message.translation);
      }

      if (message.type === "tab:active") {
        setActiveTab(shell, state, message.tabId, event.source);
      }

      if (message.type === "panel:toggle") {
        setPanelState(
          shell,
          state,
          message.panelKey || message.panelId,
          message.expanded,
          event.source,
        );
      }

      if (message.type === "minimap:toggle") {
        setMinimapState(shell, state, message.expanded, event.source);
      }

      if (message.type === "translation:add") {
        ensureChooserPane(shell);
      }

      if (message.type === "pane:close" || message.type === "pane:close-confirmed") {
        removePane(shell, state, getPaneByFrame(shell, event.source));
      }

      if (
        message.type === "session:return-confirmed"
        && state.returnRequest
        && message.requestId === state.returnRequest.id
      ) {
        state.returnRequest.index += 1;
        requestNextReturnConfirmation(shell, state);
      }

      if (
        message.type === "session:return-canceled"
        && state.returnRequest
        && message.requestId === state.returnRequest.id
      ) {
        state.returnRequest = null;
      }

      if (message.type === "field:active") {
        forwardToEditPanes(shell, event.source, {
          wagtailSideBySide: true,
          type: "field:align",
          marker: message.marker,
        });
      }
    });

    updateAddTranslationButton(shell);
    updateViewModeButtons(shell, state.viewMode);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startShell);
  } else {
    startShell();
  }
})();
