(function () {
  const HEARTBEAT_INTERVAL = 1000;
  const STALE_AFTER = 3500;
  const LAYOUT_DEBOUNCE = 150;
  const SCROLL_SYNC_DEBOUNCE = 120;
  const SCROLL_SUPPRESS_MS = 600;
  const AURA_FADE_SPEED = 0.08;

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
    if (document.getElementById("wagtail-side-by-side-userbar-styles")) {
      return;
    }

    const style = document.createElement("style");
    style.id = "wagtail-side-by-side-userbar-styles";
    style.textContent = `
      .wagtail-side-by-side-userbar {
        position: fixed;
        inset-block-end: 1rem;
        inset-inline-end: 1rem;
        z-index: 10000;
      }

      .wagtail-side-by-side-userbar .w-userbar {
        display: block;
      }

      .wagtail-side-by-side-userbar .w-userbar-items {
        display: none;
      }

      .wagtail-side-by-side-userbar .w-userbar--active .w-userbar-items {
        display: block;
      }

      .wagtail-side-by-side-userbar .w-userbar__item a {
        cursor: pointer;
      }

      .wagtail-side-by-side-aura {
        z-index: 0;
      }

      .wagtail-side-by-side-mode .content-wrapper,
      .wagtail-side-by-side-mode .content {
        background: transparent;
      }

      .wagtail-side-by-side-mode .content > * {
        position: relative;
        z-index: 1;
      }
    `;
    document.head.appendChild(style);
  }

  function installUserBarMenu(session) {
    injectStyles();

    const root = document.createElement("aside");
    root.className = "wagtail-side-by-side-userbar";
    root.setAttribute("aria-labelledby", "wagtail-side-by-side-userbar-trigger");
    root.innerHTML = `
      <div class="w-userbar w-userbar--bottom-right" data-wagtail-userbar part="userbar">
        <div class="w-userbar-nav">
          <button
            aria-controls="wagtail-side-by-side-userbar-items"
            aria-expanded="false"
            aria-haspopup="true"
            class="w-userbar-trigger"
            data-side-by-side-userbar-trigger
            id="wagtail-side-by-side-userbar-trigger"
            type="button"
          >
            <svg class="icon-wagtail w-userbar-icon" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 225 274" fill="none">
              <path fill="#fff" d="M194.897 79.492c-8.392-12.793-22.602-21.27-38.773-21.27-5.322 0-10.496.915-15.32 2.62a30.755 30.755 0 0 1-4.039-15.3c0-17.078 13.325-30.792 29.918-30.792 4.274 0 8.046.776 11.565 2.328 1.746-2.566 3.491-5.64 5.236-9.476 7.108 4.095 19.786 14.99 21.26 33.397L190.72 61.88l4.177 17.612Z"/>
              <path fill="#000" d="m49.277 186.425 8.718 18.407-1.743-30.679-6.975 12.272Z"/>
              <path fill="#000" d="m21.867 193.558 92.839-164.565C122.124 11.853 138.827 0 158.135 0c9.302 0 18.102 2.588 25.393 7.504-1.76 3.882-3.52 6.987-5.28 9.575-3.52-1.553-7.291-2.33-11.565-2.33-16.594 0-29.919 13.716-29.919 30.794 0 5.646 1.496 10.83 4.04 15.3a45.95 45.95 0 0 1 15.319-2.62c25.896 0 46.764 21.736 46.764 48.131 0 1.104-.183 2.209-.394 3.475l-.109.665h.252c-.126.906-.315 1.811-.503 2.717-.189.906-.377 1.811-.503 2.717v.259c-17.487 91.789-126.812 89.821-143.747 89.031l.112-.386-1.743-30.679-6.872 12.197-27.513 7.208Z"/>
              <path fill="#fff" d="m99.304 170.528-2.012 1.552s66.877-11.127 77.437-67.797l-10.56 3.623s-2.765 43.99-64.865 62.622Z"/>
              <path fill="#000" d="M185.54 42.697c3.332 0 6.034-2.781 6.034-6.211s-2.702-6.21-6.034-6.21c-3.333 0-6.034 2.78-6.034 6.21s2.701 6.21 6.034 6.21ZM204.648 41.144l-11.817 18.114h31.93l-20.113-18.114ZM56.252 174.153.456 273.202l41.847-14.025 15.692-54.345-1.743-30.679Z"/>
            </svg>
            <span class="w-sr-only">View Side-by-Side quick actions</span>
          </button>
          <ul
            aria-labelledby="wagtail-side-by-side-userbar-trigger"
            class="w-userbar-items"
            id="wagtail-side-by-side-userbar-items"
            role="menu"
          >
            <li class="w-userbar__item" role="presentation">
              <a
                href="#side-by-side-open-translation"
                role="menuitem"
                data-side-by-side-action="add-language"
              >
                <svg class="icon icon-plus w-action-icon" aria-hidden="true">
                  <use href="#icon-plus"></use>
                </svg>
                Open a translation
              </a>
            </li>
            <li class="w-userbar__item" role="presentation">
              <a
                href="#side-by-side-close-window"
                role="menuitem"
                data-side-by-side-action="close-window"
              >
                <svg class="icon icon-cross w-action-icon" aria-hidden="true">
                  <use href="#icon-cross"></use>
                </svg>
                Close this window
              </a>
            </li>
          </ul>
        </div>
      </div>
    `;

    const userbar = root.querySelector("[data-wagtail-userbar]");
    const toggle = root.querySelector("[data-side-by-side-userbar-trigger]");
    const menu = root.querySelector("[role='menu']");
    const menuItems = Array.from(menu.querySelectorAll("[role='menuitem']"));

    function setMenuOpen(isOpen, focusFirstItem) {
      userbar.classList.toggle("w-userbar--active", isOpen);
      toggle.setAttribute("aria-expanded", isOpen ? "true" : "false");

      if (isOpen && focusFirstItem && menuItems.length) {
        menuItems[0].focus();
      }
    }

    function closeMenu() {
      setMenuOpen(false, false);
    }

    function focusMenuItem(index) {
      const item = menuItems[index];
      if (item) {
        item.focus();
      }
    }

    root.addEventListener("click", (event) => {
      if (event.target.closest("[data-side-by-side-userbar-trigger]")) {
        event.stopPropagation();
        setMenuOpen(!userbar.classList.contains("w-userbar--active"), false);
        return;
      }

      const action = event.target.closest("[data-side-by-side-action]");
      if (!action) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      closeMenu();

      if (action.dataset.sideBySideAction === "add-language") {
        if (session.meta.embedded) {
          window.parent.postMessage({
            wagtailSideBySide: true,
            type: "translation:add",
            paneId: session.meta.paneId,
          }, window.location.origin);
          return;
        }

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
        if (session.meta.embedded) {
          window.parent.postMessage({
            wagtailSideBySide: true,
            type: "pane:close",
            paneId: session.meta.paneId,
          }, window.location.origin);
          return;
        }

        window.close();
      }
    });

    document.body.appendChild(root);

    document.addEventListener("click", closeMenu);

    root.addEventListener("keydown", (event) => {
      const isOpen = userbar.classList.contains("w-userbar--active");

      if (event.key === "Escape" && isOpen) {
        event.preventDefault();
        closeMenu();
        toggle.focus();
        return;
      }

      if (!isOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        setMenuOpen(true, false);
        focusMenuItem(event.key === "ArrowDown" ? 0 : menuItems.length - 1);
        return;
      }

      if (!isOpen || !menuItems.includes(document.activeElement)) {
        return;
      }

      const currentIndex = menuItems.indexOf(document.activeElement);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        focusMenuItem((currentIndex + 1) % menuItems.length);
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        focusMenuItem((currentIndex - 1 + menuItems.length) % menuItems.length);
      }
      if (event.key === "Home") {
        event.preventDefault();
        focusMenuItem(0);
      }
      if (event.key === "End") {
        event.preventDefault();
        focusMenuItem(menuItems.length - 1);
      }
    });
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
        state.targetY = rect.top + rect.height / 2;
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
      state.targetY = rect.top + rect.height / 2;
      state.targetWidth = window.innerWidth * 1.2;
    }

    function drawBlob(x, y, width, alpha, pulse) {
      const palette = getPalette();
      const height = 42 + pulse * 5;
      const gradient = context.createLinearGradient(0, y - height, 0, y + height);
      gradient.addColorStop(0, `rgba(${palette.edge}, 0)`);
      gradient.addColorStop(0.5, `rgba(${palette.core}, ${0.24 * alpha})`);
      gradient.addColorStop(1, `rgba(${palette.edge}, 0)`);

      context.save();
      context.fillStyle = gradient;
      context.fillRect(0, y - height, window.innerWidth, height * 2);
      context.restore();

      context.save();
      context.globalAlpha = 0.55 * alpha;
      context.strokeStyle = `rgba(${palette.core}, 0.82)`;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(window.innerWidth, y);
      context.stroke();
      context.restore();
    }

    function drawParticles(x, y, width, alpha, time) {
      const palette = getPalette();
      context.save();
      context.globalAlpha = 0.5 * alpha;
      for (let index = 0; index < 7; index += 1) {
        const offset = (index / 7) * Math.PI * 2;
        const radius = width * (0.25 + (index % 3) * 0.08);
        const px = x + Math.cos(time * 0.0014 + offset) * radius;
        const py = y + Math.sin(time * 0.0018 + offset) * 18;
        context.fillStyle = index % 2
          ? `rgba(${palette.particleB}, 0.85)`
          : `rgba(${palette.particleA}, 0.85)`;
        context.beginPath();
        context.arc(px, py, 2.2, 0, Math.PI * 2);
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

  function startEmbeddedSession(params) {
    const meta = {
      embedded: true,
      sessionId: params.get("session") || "embedded",
      windowId: params.get("pane") || getWindowId("embedded"),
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
      getOpenPageIds() {
        return this.meta.openPageIds;
      },
      getChooseUrl() {
        return getChooseUrl(this);
      },
      getParticipants() {
        return [];
      },
    };

    if (meta.role === "edit") {
      installUserBarMenu(window.wagtailSideBySideSession);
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
    });
  }

  function startSession() {
    const params = getParams();
    if (params.get("side_by_side") !== "1") {
      return;
    }

    if (isEmbedded()) {
      startEmbeddedSession(params);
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
        window.wagtailSideBySideSession.alignToMarker(message.marker);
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
    installUserBarMenu(window.wagtailSideBySideSession);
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
