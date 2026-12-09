(() => {
  let deferredPrompt = null;

  const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  const isIos = () =>
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  const isMacSafari = () =>
    /Macintosh|Mac OS X/.test(navigator.userAgent) &&
    /Safari/.test(navigator.userAgent) &&
    !/Chrome|Chromium|Edg/.test(navigator.userAgent);

  function instructions() {
    if (isStandalone()) return "X-MOOD PLATFORM is already installed on this device.";
    if (isIos()) {
      return "On iPhone or iPad, open this page in Safari, tap Share, then choose Add to Home Screen.";
    }
    if (isMacSafari()) {
      return "In Safari on macOS, choose File, then Add to Dock.";
    }
    if (/Android/.test(navigator.userAgent)) {
      return "Use the browser's Install app prompt when available, or open the browser menu and choose Install app / Add to Home screen.";
    }
    return "Use the install icon in the browser address bar, or open the browser menu and choose Install app.";
  }

  async function requestInstall() {
    if (isStandalone()) return "already-installed";
    if (!deferredPrompt) return instructions();

    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      return choice && choice.outcome === "accepted"
        ? "accepted"
        : "dismissed";
    } catch (_) {
      return instructions();
    }
  }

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
    openPwa() {
      window.location.assign(window.location.origin + "/");
    },
  });
})();
