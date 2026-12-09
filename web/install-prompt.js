(() => {
  let deferredPrompt = null;
  let bannerDismissed = false;
  let bannerEl = null;

  const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  const isIos = () =>
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  const isMacSafari = () =>
    /Macintosh/i.test(navigator.userAgent) &&
    /Safari/i.test(navigator.userAgent) &&
    !/Chrome|Chromium/i.test(navigator.userAgent);

  function instructions() {
    if (isStandalone()) return "already-installed";
    if (isIos()) return "ios-safari";
    if (isMacSafari()) return "mac-safari";
    if (/Android/i.test(navigator.userAgent)) return "android-menu";
    return "desktop-menu";
  }

  function removeBanner() {
    if (bannerEl && bannerEl.parentNode) {
      bannerEl.parentNode.removeChild(bannerEl);
    }
    bannerEl = null;
  }

  function showAutoInstallBanner() {
    if (isStandalone() || bannerDismissed || bannerEl || !document.body) return;

    const dir = (document.documentElement.getAttribute("dir") || "rtl").toLowerCase();
    const isRtl = dir === "rtl";
    const title = isRtl
      ? "تثبيت منصة X-MOOD على جهازك"
      : "Install X-MOOD PLATFORM";
    const subtitle = isRtl
      ? "ثبّت المنصة على سطح المكتب أو الشاشة الرئيسية للوصول الفوري دون إعادة فتح المتصفح."
      : "Install the platform on your desktop or home screen for instant standalone access.";
    const actionLabel = isRtl ? "تثبيت المنصة" : "Install Now";
    const closeLabel = isRtl ? "إغلاق" : "Dismiss";

    const wrap = document.createElement("div");
    wrap.id = "xmood-auto-install-banner";
    wrap.setAttribute("dir", isRtl ? "rtl" : "ltr");
    wrap.style.cssText = [
      "position:fixed",
      "top:12px",
      "left:50%",
      "transform:translateX(-50%)",
      "z-index:2147483647",
      "width:min(94vw,620px)",
      "background:#111827",
      "color:#f9fafb",
      "border:1px solid rgba(255,255,255,0.16)",
      "border-radius:14px",
      "padding:12px 14px",
      "box-shadow:0 14px 34px rgba(0,0,0,0.45)",
      "display:flex",
      "align-items:center",
      "justify-content:space-between",
      "gap:12px",
      "font-family:system-ui,-apple-system,sans-serif"
    ].join(";");

    const textBox = document.createElement("div");
    textBox.style.cssText = "flex:1;min-width:0;";

    const titleEl = document.createElement("div");
    titleEl.textContent = title;
    titleEl.style.cssText = "font-size:14px;font-weight:700;line-height:1.35;margin-bottom:2px;";

    const subEl = document.createElement("div");
    subEl.textContent = subtitle;
    subEl.style.cssText = "font-size:12px;color:#d1d5db;line-height:1.35;";

    textBox.appendChild(titleEl);
    textBox.appendChild(subEl);

    const actionsBox = document.createElement("div");
    actionsBox.style.cssText = "display:flex;align-items:center;gap:8px;flex-shrink:0;";

    const installBtn = document.createElement("button");
    installBtn.type = "button";
    installBtn.textContent = actionLabel;
    installBtn.style.cssText = [
      "background:#2563eb",
      "color:#ffffff",
      "border:none",
      "border-radius:10px",
      "padding:8px 12px",
      "font-size:12.5px",
      "font-weight:700",
      "cursor:pointer"
    ].join(";");
    installBtn.addEventListener("click", async () => {
      const res = await requestInstall();
      if (res === "accepted" || res === "already-installed") {
        removeBanner();
      }
    });

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = closeLabel;
    closeBtn.style.cssText = [
      "background:transparent",
      "color:#9ca3af",
      "border:1px solid rgba(255,255,255,0.2)",
      "border-radius:10px",
      "padding:7px 10px",
      "font-size:12px",
      "cursor:pointer"
    ].join(";");
    closeBtn.addEventListener("click", () => {
      bannerDismissed = true;
      removeBanner();
    });

    actionsBox.appendChild(installBtn);
    actionsBox.appendChild(closeBtn);
    wrap.appendChild(textBox);
    wrap.appendChild(actionsBox);
    document.body.appendChild(wrap);
    bannerEl = wrap;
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
    showAutoInstallBanner();
  });

  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(() => {
      showAutoInstallBanner();
    }, 600);
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    removeBanner();
  });

  window.XmoodInstall = Object.freeze({
    requestInstall,
    instructions,
    isStandalone,
    showAutoInstallBanner,
    dismissAutoInstallBanner: () => {
      bannerDismissed = true;
      removeBanner();
    },
    openPwa() {
      if (window.location.pathname !== "/") {
        window.location.assign(window.location.origin + "/");
      }
    }
  });

  window.xmoodRequestInstall = () => window.XmoodInstall.requestInstall();
  window.xmoodOpenPwa = () => window.XmoodInstall.openPwa();
  window.xmoodShowAutoInstall = () => window.XmoodInstall.showAutoInstallBanner();
})();
