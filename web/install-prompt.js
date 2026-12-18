(() => {
  let deferredPrompt = null;
  const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  function instructions() {
    if (isStandalone()) return "already-installed";
    const ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod/i.test(ua) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
      return "ios-safari";
    }
    if (/Macintosh/i.test(ua) && /Safari/i.test(ua) && !/Chrome|Chromium/i.test(ua)) {
      return "mac-safari";
    }
    if (/Android/i.test(ua)) return "android-menu";
    return "desktop-menu";
  }

  async function requestInstall() {
    if (isStandalone()) return "already-installed";
    if (!deferredPrompt) return instructions();
    const event = deferredPrompt;
    deferredPrompt = null;
    try {
      await event.prompt();
      const choice = await event.userChoice;
      return choice && choice.outcome === "accepted" ? "accepted" : "dismissed";
    } catch (_) {
      return instructions();
    }
  }

  function openPwa() {
    if (window.location.pathname !== "/") {
      window.location.assign(window.location.origin + "/");
    }
  }

  // Capture the browser's native install event, but never interrupt page load.
  // Installation starts only after the user activates the dedicated Flutter button.
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
  });

  window.XMoodInstall = Object.freeze({
    requestInstall,
    instructions,
    isStandalone,
    openPwa,
  });
  window.xMoodRequestInstall = () => window.XMoodInstall.requestInstall();
  window.xMoodOpenPwa = () => window.XMoodInstall.openPwa();
})();
