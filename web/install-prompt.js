(() => {
  let deferredPrompt = null;
  let promptInFlight = null;
  let installedByEvent = false;
  let installedState = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

  const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const isIos = () =>
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isIosSafari = () =>
    isIos() && /Safari/i.test(navigator.userAgent) &&
    !/(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA)/i.test(navigator.userAgent);
  const isMacSafari = () =>
    /Macintosh/i.test(navigator.userAgent) && /Safari/i.test(navigator.userAgent) &&
    !/Chrome|Chromium/i.test(navigator.userAgent);

  function notifyInstallStateChange() {
    window.dispatchEvent(new Event("x-mood-install-state-change"));
  }

  async function detectInstalledPwa() {
    if (isStandalone()) return true;
    if (typeof navigator.getInstalledRelatedApps !== "function") return false;
    try {
      const installedApps = await navigator.getInstalledRelatedApps();
      const manifestUrl = new URL("/manifest.json", window.location.origin).href;
      const appId = new URL("/", window.location.origin).href;
      return installedApps.some((app) =>
        app.platform === "webapp" &&
        ((app.url && new URL(app.url, window.location.origin).href === manifestUrl) ||
          (app.id && new URL(app.id, window.location.origin).href === appId))
      );
    } catch (_) {
      return false;
    }
  }

  const installedStateReady = detectInstalledPwa().then((installed) => {
    // A native event is authoritative; a late startup probe must not overwrite it.
    installedState = installedByEvent || isStandalone() || (installed && !deferredPrompt && !promptInFlight);
    notifyInstallStateChange();
    return installedState;
  }).catch(() => {
    installedState = installedByEvent || isStandalone();
    return installedState;
  });

  function instructions() {
    if (isStandalone() || installedState) return "already-installed";
    if (isIos()) return isIosSafari() ? "ios-safari" : "ios-browser-share";
    if (isMacSafari()) return "mac-safari";
    if (/Android/i.test(navigator.userAgent)) return "android-menu";
    return "desktop-menu";
  }

  function requestInstall() {
    if (isStandalone() || installedState) return Promise.resolve("already-installed");
    if (promptInFlight) return promptInFlight;
    if (!deferredPrompt) return Promise.resolve(instructions());
    const event = deferredPrompt;
    deferredPrompt = null;
    notifyInstallStateChange();
    let promptResult;
    try {
      promptResult = event.prompt();
    } catch (_) {
      return Promise.resolve(instructions());
    }
    promptInFlight = Promise.resolve(promptResult)
      .then((result) => result && result.outcome ? result : event.userChoice)
      .then((choice) => installedState || isStandalone() ? "already-installed" :
        choice && choice.outcome === "accepted" ? "accepted" : "dismissed")
      .catch(() => instructions())
      .finally(() => { promptInFlight = null; notifyInstallStateChange(); });
    return promptInFlight;
  }

  function openPwa() {
    if (window.location.pathname !== "/") {
      window.location.assign(new URL("/", window.location.origin).href);
    }
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    // Capture immediately. Waiting for getInstalledRelatedApps() can strand
    // a real browser prompt during the first user click.
    if (installedByEvent || isStandalone()) return;
    installedState = false;
    deferredPrompt = event;
    notifyInstallStateChange();
  });

  window.addEventListener("appinstalled", () => {
    installedByEvent = true;
    installedState = true;
    deferredPrompt = null;
    notifyInstallStateChange();
  });

  function isInstalled() {
    return installedStateReady.then(() => installedState || isStandalone());
  }

  window.XMoodInstall = Object.freeze({
    requestInstall, instructions, isStandalone, isInstalled, openPwa,
    hasPrompt: () => deferredPrompt !== null && !installedState,
  });
  window.xMoodRequestInstall = () => window.XMoodInstall.requestInstall();
  window.xMoodOpenPwa = () => window.XMoodInstall.openPwa();
  window.xMoodHasInstallPrompt = () => window.XMoodInstall.hasPrompt();
  window.xMoodIsInstalled = () => window.XMoodInstall.isInstalled();
})();
