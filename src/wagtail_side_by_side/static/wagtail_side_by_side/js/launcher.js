(function () {
  function encodeReadableQueryValue(value) {
    return encodeURIComponent(value).replace(/%2F/g, "/");
  }

  function toReadableUrl(url) {
    const search = Array.from(url.searchParams.entries())
      .map(([key, value]) => {
        return `${encodeURIComponent(key)}=${encodeReadableQueryValue(value)}`;
      })
      .join("&");
    return `${url.pathname}${search ? `?${search}` : ""}${url.hash}`;
  }

  function withNext(url) {
    const nextUrl = new URL(url, window.location.origin);
    nextUrl.searchParams.set(
      "next",
      `${window.location.pathname}${window.location.search}${window.location.hash}`,
    );
    return toReadableUrl(nextUrl);
  }

  function launchSideBySideShell(event) {
    const trigger = event.target.closest("[data-side-by-side-shell]");
    if (!trigger) {
      return;
    }

    const url = trigger.getAttribute("href");
    if (!url) {
      return;
    }

    trigger.setAttribute("href", withNext(url));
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

  document.addEventListener("click", launchSideBySideShell);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applySideBySideMode);
  } else {
    applySideBySideMode();
  }
})();
