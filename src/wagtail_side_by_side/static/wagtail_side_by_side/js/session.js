(function () {
  const HEARTBEAT_INTERVAL = 1000;
  const STALE_AFTER = 3500;
  const LAYOUT_DEBOUNCE = 150;
  const SCROLL_SYNC_DEBOUNCE = 120;
  const SCROLL_SUPPRESS_MS = 600;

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

  function getWindowId(sessionId) {
    if (window.name && window.name.startsWith("wagtail-side-by-side-")) {
      return window.name;
    }
    return `wagtail-side-by-side-${sessionId}-${Math.random().toString(36).slice(2)}`;
  }

  function getWindowState(meta) {
    return {
      ...meta,
      screenX: window.screenX,
      screenY: window.screenY,
      outerWidth: window.outerWidth,
      outerHeight: window.outerHeight,
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      lastSeen: Date.now(),
    };
  }

  function getOpenPageIds(session) {
    const pageIds = new Set(session.meta.openPageIds);
    for (const participant of session.getParticipants()) {
      if (participant.role === "edit" && participant.pageId) {
        pageIds.add(participant.pageId);
      }
    }
    return Array.from(pageIds).sort((left, right) => Number(left) - Number(right));
  }

  function getChooseUrl(session) {
    const params = new URLSearchParams({
      side_by_side: "1",
      session: session.meta.sessionId,
      origin_page: session.meta.originPageId,
      slot: getNextSlot(session),
    });

    for (const pageId of getOpenPageIds(session)) {
      params.append("open_pages", pageId);
    }

    return `/admin/side-by-side/choose/${session.meta.originPageId}/?${params.toString()}`;
  }

  function getNextSlot(session) {
    const slots = session.getParticipants().map((participant) => Number(participant.slot));
    const numericSlots = slots.filter((slot) => Number.isFinite(slot));
    if (!numericSlots.length) {
      return 0;
    }
    return Math.max(...numericSlots) + 1;
  }

  function getWindowFeatures(session) {
    const participants = session.getParticipants();
    const availableWidth = window.screen.availWidth || window.screen.width;
    const availableHeight = window.screen.availHeight || window.screen.height;
    const left = window.screen.availLeft || 0;
    const top = window.screen.availTop || 0;
    const nextSlot = getNextSlot(session);
    const windowCount = Math.max(participants.length + 1, nextSlot + 1, 2);
    const baseWidth = Math.floor(availableWidth / windowCount);
    const width = nextSlot === windowCount - 1
      ? availableWidth - baseWidth * nextSlot
      : baseWidth;
    const nextLeft = left + baseWidth * nextSlot;

    return `popup=yes,width=${width},height=${availableHeight},left=${nextLeft},top=${top}`;
  }

  function getParticipantSignature(participants) {
    return participants.map((participant) => participant.windowId).join("|");
  }

  function arrangeWindows(session) {
    const participants = session.getParticipants();
    const slot = Number(session.meta.slot);
    const expectedWindowCount = Math.max(
      participants.length,
      session.meta.openPageIds.length + (session.meta.role === "chooser" ? 1 : 0),
      Number.isFinite(slot) ? slot + 1 : 0,
    );

    if (expectedWindowCount < 2) {
      return;
    }

    const participantIndex = participants.findIndex((participant) => {
      return participant.windowId === session.meta.windowId;
    });
    const index = Number.isFinite(slot) ? slot : participantIndex;
    if (index === -1) {
      return;
    }

    const availableWidth = window.screen.availWidth || window.screen.width;
    const availableHeight = window.screen.availHeight || window.screen.height;
    const screenLeft = window.screen.availLeft || 0;
    const screenTop = window.screen.availTop || 0;
    const baseWidth = Math.floor(availableWidth / expectedWindowCount);
    const width = index === expectedWindowCount - 1
      ? availableWidth - baseWidth * index
      : baseWidth;
    const left = screenLeft + baseWidth * index;

    try {
      window.moveTo(left, screenTop);
      window.resizeTo(width, availableHeight);
    } catch (error) {
      // Browsers may ignore or reject window management calls.
    }
  }

  function injectStyles() {
    if (document.getElementById("wagtail-side-by-side-bird-styles")) {
      return;
    }

    const style = document.createElement("style");
    style.id = "wagtail-side-by-side-bird-styles";
    style.textContent = `
      .wagtail-side-by-side-bird {
        position: fixed;
        inset-block-end: 1rem;
        inset-inline-end: 1rem;
        z-index: 10000;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 0.25rem;
        font-family: system-ui, sans-serif;
      }

      .wagtail-side-by-side-bird__button {
        border: 0;
        border-radius: 999px;
        background: #111827;
        color: #fff;
        cursor: pointer;
        font-size: 1.25rem;
        line-height: 1;
        padding: 0.6rem 0.7rem;
        box-shadow: 0 0.25rem 0.75rem rgb(0 0 0 / 20%);
      }

      .wagtail-side-by-side-bird__menu {
        display: none;
        min-width: 12rem;
        border: 1px solid #d1d5db;
        border-radius: 0.25rem;
        background: #fff;
        box-shadow: 0 0.5rem 1.5rem rgb(0 0 0 / 18%);
        padding: 0.35rem;
      }

      .wagtail-side-by-side-bird[data-open="true"] .wagtail-side-by-side-bird__menu {
        display: block;
      }

      .wagtail-side-by-side-bird__menu button {
        display: block;
        width: 100%;
        border: 0;
        border-radius: 0.2rem;
        background: transparent;
        color: #111827;
        cursor: pointer;
        font: inherit;
        padding: 0.5rem 0.65rem;
        text-align: start;
      }

      .wagtail-side-by-side-bird__menu button:hover,
      .wagtail-side-by-side-bird__menu button:focus {
        background: #f3f4f6;
        outline: none;
      }
    `;
    document.head.appendChild(style);
  }

  function installBird(session) {
    injectStyles();

    const root = document.createElement("div");
    root.className = "wagtail-side-by-side-bird";
    root.innerHTML = `
      <button class="wagtail-side-by-side-bird__button" type="button" aria-expanded="false" aria-label="Side-by-Side">🐦</button>
      <div class="wagtail-side-by-side-bird__menu">
        <button type="button" data-side-by-side-action="add-language">Open a translation</button>
        <button type="button" data-side-by-side-action="close-window">Close this window</button>
      </div>
    `;

    const toggle = root.querySelector(".wagtail-side-by-side-bird__button");
    toggle.addEventListener("click", () => {
      const isOpen = root.getAttribute("data-open") === "true";
      root.setAttribute("data-open", isOpen ? "false" : "true");
      toggle.setAttribute("aria-expanded", isOpen ? "false" : "true");
    });

    root.addEventListener("click", (event) => {
      const action = event.target.closest("[data-side-by-side-action]");
      if (!action) {
        return;
      }

      root.setAttribute("data-open", "false");
      toggle.setAttribute("aria-expanded", "false");

      if (action.dataset.sideBySideAction === "add-language") {
        const chooser = window.open(
          getChooseUrl(session),
          `wagtail-side-by-side-choose-${session.meta.sessionId}-${Date.now()}`,
          getWindowFeatures(session),
        );
        if (!chooser) {
          window.alert("Side-by-Side needs permission to open another window.");
          return;
        }
        chooser.focus();
      }

      if (action.dataset.sideBySideAction === "close-window") {
        window.close();
      }
    });

    document.body.appendChild(root);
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
        markers.set(key, element);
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

  function installScrollSync(session) {
    if (session.meta.role !== "edit") {
      return;
    }

    let scrollTimer = null;
    let suppressUntil = 0;
    let lastBroadcastKey = null;
    const scrollContainer = getScrollContainer();

    function broadcastMarker(key) {
      if (!key || Date.now() < suppressUntil || key === lastBroadcastKey) {
        return;
      }

      lastBroadcastKey = key;
      session.channel.postMessage({
        type: "marker:active",
        marker: {
          key,
          windowId: session.meta.windowId,
          pageId: session.meta.pageId,
        },
      });
    }

    function alignToMarker(key) {
      const marker = getMarkers().get(key);
      if (!marker) {
        return;
      }

      suppressUntil = Date.now() + SCROLL_SUPPRESS_MS;
      const rect = marker.getBoundingClientRect();
      const containerRect = scrollContainer === document.scrollingElement
        ? { top: 0, bottom: window.innerHeight }
        : scrollContainer.getBoundingClientRect();
      const viewportHeight = containerRect.bottom - containerRect.top;
      const currentScrollTop = scrollContainer === document.scrollingElement
        ? window.scrollY
        : scrollContainer.scrollTop;
      const targetY = currentScrollTop + rect.top - containerRect.top - viewportHeight * 0.25;
      scrollContainer.scrollTo({
        top: Math.max(0, targetY),
        behavior: "smooth",
      });
    }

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
            broadcastMarker(marker.key);
          }
        }, SCROLL_SYNC_DEBOUNCE);
      },
      { passive: true },
    );

    session.alignToMarker = alignToMarker;
    session.getMarkers = () => Array.from(getMarkers().keys());
    session.getScrollContainer = getScrollContainer;
  }

  function startSession() {
    const params = getParams();
    if (params.get("side_by_side") !== "1") {
      return;
    }

    const sessionId = params.get("session");
    if (!sessionId || !("BroadcastChannel" in window)) {
      return;
    }

    const participants = new Map();
    let layoutTimer = null;
    let participantSignature = "";
    let isSideBySideNavigation = false;
    const meta = {
      sessionId,
      windowId: getWindowId(sessionId),
      role: getRole(),
      pageId: getPageIdFromPath(),
      originPageId: params.get("origin_page"),
      openPageIds: params.getAll("open_pages"),
      slot: params.get("slot"),
    };
    const channel = new BroadcastChannel(`wagtail-side-by-side:${sessionId}`);

    function publish(type) {
      const participant = getWindowState(meta);
      participants.set(meta.windowId, participant);
      channel.postMessage({
        type,
        participant,
      });
    }

    function removeStaleParticipants() {
      let changed = false;
      const staleBefore = Date.now() - STALE_AFTER;
      for (const [windowId, participant] of participants) {
        if (windowId !== meta.windowId && participant.lastSeen < staleBefore) {
          participants.delete(windowId);
          changed = true;
        }
      }
      return changed;
    }

    function scheduleLayout() {
      window.clearTimeout(layoutTimer);
      layoutTimer = window.setTimeout(() => {
        const nextSignature = getParticipantSignature(
          window.wagtailSideBySideSession.getParticipants(),
        );
        if (nextSignature !== participantSignature) {
          participantSignature = nextSignature;
          arrangeWindows(window.wagtailSideBySideSession);
        }
      }, LAYOUT_DEBOUNCE);
    }

    channel.addEventListener("message", (event) => {
      const message = event.data || {};
      if (
        message.type === "marker:active"
        && message.marker
        && message.marker.windowId !== meta.windowId
        && window.wagtailSideBySideSession.alignToMarker
      ) {
        window.wagtailSideBySideSession.alignToMarker(message.marker.key);
        return;
      }

      const participant = message.participant;
      if (!participant || participant.sessionId !== sessionId) {
        return;
      }

      if (message.type === "window:leave") {
        participants.delete(participant.windowId);
        scheduleLayout();
        return;
      }

      const isNewParticipant = !participants.has(participant.windowId);
      participants.set(participant.windowId, {
        ...participant,
        lastSeen: Date.now(),
      });
      if (isNewParticipant) {
        scheduleLayout();
      }
    });

    window.wagtailSideBySideSession = {
      channel,
      meta,
      getOpenPageIds() {
        return getOpenPageIds(this);
      },
      getChooseUrl() {
        return getChooseUrl(this);
      },
      getParticipants() {
        removeStaleParticipants();
        return Array.from(participants.values()).sort((left, right) => {
          const leftSlot = Number(left.slot);
          const rightSlot = Number(right.slot);
          if (Number.isFinite(leftSlot) && Number.isFinite(rightSlot)) {
            return leftSlot - rightSlot || left.windowId.localeCompare(right.windowId);
          }
          return left.screenX - right.screenX || left.windowId.localeCompare(right.windowId);
        });
      },
    };

    document.addEventListener("click", (event) => {
      const link = event.target.closest("a[href]");
      if (!link) {
        return;
      }

      const url = new URL(link.href, window.location.origin);
      if (
        url.origin === window.location.origin
        && url.searchParams.get("side_by_side") === "1"
        && url.searchParams.get("session") === sessionId
      ) {
        isSideBySideNavigation = true;
      }
    });

    publish("window:join");
    installBird(window.wagtailSideBySideSession);
    installScrollSync(window.wagtailSideBySideSession);
    scheduleLayout();

    const heartbeat = window.setInterval(() => {
      if (removeStaleParticipants()) {
        scheduleLayout();
      }
      publish("window:heartbeat");
    }, HEARTBEAT_INTERVAL);

    window.addEventListener("pagehide", () => {
      window.clearInterval(heartbeat);
      if (!isSideBySideNavigation) {
        publish("window:leave");
      }
      channel.close();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startSession);
  } else {
    startSession();
  }
})();
