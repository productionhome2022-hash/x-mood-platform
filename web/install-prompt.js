(() => {
  let deferredPrompt = null;
  const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isIosSafari = () => isIos() && /Safari/i.test(navigator.userAgent) && !/(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA)/i.test(navigator.userAgent);
  const isMacSafari = () => /Macintosh/i.test(navigator.userAgent) && /Safari/i.test(navigator.userAgent) && !/Chrome|Chromium/i.test(navigator.userAgent);

  function instructions() {
    if (isStandalone()) return "already-installed";
    if (isIos()) return isIosSafari() ? "ios-safari" : "ios-browser-share";
    if (isMacSafari()) return "mac-safari";
    if (/Android/i.test(navigator.userAgent)) return "android-menu";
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
    if (window.location.pathname !== "/") window.location.assign(window.location.origin + "/");
  }

  // Capture the browser's native install event, but never inject a floating
  // dialog/overlay. Installation starts only from the in-flow PWA card.
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
  });
  window.addEventListener("appinstalled", () => { deferredPrompt = null; });

  window.XMoodInstall = Object.freeze({ requestInstall, instructions, isStandalone, openPwa });
  window.xMoodRequestInstall = () => window.XMoodInstall.requestInstall();
  window.xMoodOpenPwa = () => window.XMoodInstall.openPwa();
})();
