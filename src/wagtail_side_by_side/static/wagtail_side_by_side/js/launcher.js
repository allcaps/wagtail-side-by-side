(function () {
  function makeSessionId() {
    if (window.crypto && window.crypto.randomUUID) {
      return window.crypto.randomUUID();
    }
    return "sbs-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
  }

  function withSession(url, sessionId, slot) {
    const nextUrl = new URL(url, window.location.origin);
    nextUrl.searchParams.set("session", sessionId);
    nextUrl.searchParams.set("slot", slot);
    return nextUrl.toString();
  }

  function getWindowFeatures(position) {
    const availableWidth = window.screen.availWidth || window.screen.width;
    const availableHeight = window.screen.availHeight || window.screen.height;
    const left = window.screen.availLeft || 0;
    const top = window.screen.availTop || 0;
    const width = Math.floor(availableWidth / 2);

    if (position === "left") {
      return `popup=yes,width=${width},height=${availableHeight},left=${left},top=${top}`;
    }

    return `popup=yes,width=${availableWidth - width},height=${availableHeight},left=${left + width},top=${top}`;
  }

  function launchSideBySide(event) {
    const trigger = event.target.closest("[data-side-by-side-launch]");
    if (!trigger) {
      return;
    }

    const editUrl = trigger.getAttribute("data-side-by-side-edit-url");
    const chooseUrl = trigger.getAttribute("data-side-by-side-choose-url");
    if (!editUrl || !chooseUrl) {
      return;
    }

    event.preventDefault();

    const sessionId = makeSessionId();
    const editWindow = window.open(
      "",
      `wagtail-side-by-side-edit-${sessionId}`,
      getWindowFeatures("left"),
    );
    const chooseWindow = window.open(
      "",
      `wagtail-side-by-side-choose-${sessionId}`,
      getWindowFeatures("right"),
    );

    if (!editWindow || !chooseWindow) {
      if (editWindow) {
        editWindow.close();
      }
      if (chooseWindow) {
        chooseWindow.close();
      }
      window.alert("Side-by-Side needs permission to open two windows.");
      return;
    }

    editWindow.location.href = withSession(editUrl, sessionId, 0);
    chooseWindow.location.href = withSession(chooseUrl, sessionId, 1);
    chooseWindow.focus();
  }

  function applySideBySideMode() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("side_by_side") !== "1") {
      return;
    }

    document.documentElement.classList.add("wagtail-side-by-side-mode");

    const style = document.createElement("style");
    style.textContent = `
      .wagtail-side-by-side-mode .wrapper {
        padding-inline-start: 0;
      }

      .wagtail-side-by-side-mode aside#wagtail-sidebar {
        display: none;
      }

      .wagtail-side-by-side-mode header {
        display: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  document.addEventListener("click", launchSideBySide);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applySideBySideMode);
  } else {
    applySideBySideMode();
  }
})();
