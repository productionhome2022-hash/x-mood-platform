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
    if (isStandalone()) return "already-installed";
    if (isIos()) {
      return "ios-safari";
    }
    if (isMacSafari()) {
      return "mac-safari";
    }
    if (/Android/.test(navigator.userAgent)) {
      return "android-menu";
    }
    return "desktop-menu";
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
      if (window.location.pathname !== "/") window.location.assign(window.location.origin + "/");
    },
  });
  window.xMoodRequestInstall = () => window.XMoodInstall.requestInstall();
  window.xMoodOpenPwa = () => window.XMoodInstall.openPwa();
})();
