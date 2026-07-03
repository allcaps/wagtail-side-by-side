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

  function getOpenPageIds(shell) {
    return getPanes(shell)
      .filter((pane) => pane.dataset.paneType === "edit" && pane.dataset.pageId)
      .map((pane) => pane.dataset.pageId);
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

  function removePane(shell, pane) {
    if (!pane) {
      return;
    }
    pane.remove();
    updateChooserUrl(shell);
  }

  function updateChooserUrl(shell) {
    const chooser = shell.querySelector("[data-pane-type='chooser'] iframe");
    if (chooser) {
      chooser.src = getChooseUrl(shell);
    }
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

  function openTranslation(shell, detail) {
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
    const chooser = shell.querySelector("[data-pane-type='chooser']");
    if (chooser) {
      chooser.replaceWith(pane);
    } else {
      getPanesElement(shell).appendChild(pane);
    }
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
      frame.contentWindow.postMessage(payload, window.location.origin);
    }
  }

  function startShell() {
    const shell = getShell();
    if (!shell) {
      return;
    }

    document.addEventListener("click", (event) => {
      const add = event.target.closest("[data-side-by-side-add-translation]");
      if (add) {
        ensureChooserPane(shell);
        return;
      }

      const close = event.target.closest("[data-side-by-side-close-pane]");
      if (close) {
        removePane(shell, close.closest("[data-side-by-side-pane]"));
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
        openTranslation(shell, message.translation);
      }

      if (message.type === "translation:add") {
        ensureChooserPane(shell);
      }

      if (message.type === "pane:close") {
        removePane(shell, getPaneByFrame(shell, event.source));
      }

      if (message.type === "field:active") {
        forwardToEditPanes(shell, event.source, {
          wagtailSideBySide: true,
          type: "field:align",
          marker: message.marker,
        });
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startShell);
  } else {
    startShell();
  }
})();
