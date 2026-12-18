const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "web/index.html"), "utf8");
const bootstrap = fs.readFileSync(path.join(root, "web/flutter_bootstrap.js"), "utf8");
const offline = fs.readFileSync(path.join(root, "web/offline.html"), "utf8");
const prompt = fs.readFileSync(path.join(root, "web/install-prompt.js"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "web/manifest.json"), "utf8"));
const downloads = fs.readFileSync(
  path.join(root, "lib/widgets/x_mood_app_downloads.dart"),
  "utf8",
);
const webBridge = fs.readFileSync(
  path.join(root, "lib/services/web_install_prompt_web.dart"),
  "utf8",
);
const baseline = fs.readFileSync(
  path.join(root, "docs/governance/CURRENT_EXECUTIVE_BASELINE.md"),
  "utf8",
);
const decisions = fs.readFileSync(
  path.join(root, "docs/governance/DECISION_REGISTER.md"),
  "utf8",
);

test("JavaScript install bridge names exactly match the Dart interop bindings", () => {
  assert.ok(webBridge.includes("@JS('window.xMoodRequestInstall')"));
  assert.ok(webBridge.includes("@JS('window.xMoodOpenPwa')"));
  assert.ok(prompt.includes("window.xMoodRequestInstall=()=>window.XMoodInstall.requestInstall();"));
  assert.ok(prompt.includes("window.xMoodOpenPwa=()=>window.XMoodInstall.openPwa();"));
  assert.ok(!prompt.includes("window.xmoodRequestInstall"));
  assert.ok(!prompt.includes("window.xmoodOpenPwa"));
  assert.ok(!html.includes("xmoodShowAutoInstall"));
});

test("PWA install prompt is automatic, compact, non-modal and retains the dedicated user control", () => {
  assert.ok(prompt.includes('window.addEventListener("beforeinstallprompt"'));
  assert.ok(prompt.includes("event.preventDefault()"));
  assert.ok(prompt.includes("function showAutomaticPrompt()"));
  assert.ok(prompt.includes("scheduleAutomaticPrompt,{once:true}"));
  assert.ok(prompt.includes("}, 8000)"));
  assert.ok(prompt.includes('document.visibilityState === "visible"'));
  assert.ok(prompt.includes("DOMContentLoaded"));
  assert.ok(prompt.includes("sessionStorage"));
  assert.ok(prompt.includes('panel.setAttribute("role", "dialog")'));
  assert.ok(prompt.includes('panel.setAttribute("aria-modal", "false")'));
  assert.ok(prompt.includes('panel.id = "x-mood-install-prompt"'));
  assert.ok(prompt.includes('maxWidth:"280px"'));
  assert.ok(prompt.includes('gridTemplateColumns:"minmax(0,1fr) auto"'));
  assert.ok(prompt.includes('bottom:"calc(env(safe-area-inset-bottom, 0px) + 8px)"'));
  assert.ok(prompt.includes('body.style.display = "block"'));
  assert.ok(prompt.includes('title.style.maxWidth = "none"'));
  assert.ok(prompt.includes('padding:"6px 8px"'));
  assert.ok(prompt.includes('display:"none"'));
  assert.ok(prompt.includes('fontSize:"11px"'));
  assert.ok(prompt.includes('fontFamily:"IBM Plex Sans Arabic, sans-serif"'));
  assert.ok(html.includes('font-family: "IBM Plex Sans Arabic", sans-serif;'));
  assert.ok(html.includes('/assets/fonts/IBMPlexSansArabic-Regular.ttf'));
  assert.ok(html.includes('/assets/fonts/IBMPlexSansArabic-Bold.ttf'));
  assert.ok(prompt.includes('install.addEventListener("click"'));
  assert.ok(prompt.includes("await requestInstall()"));
  assert.ok(prompt.includes("await event.prompt()"));
  assert.ok(prompt.includes("window.XMoodInstall"));
  assert.ok(downloads.includes("onPressed: () => _requestDeviceInstall(context)"));
});
test("Flutter install control invokes the browser bridge only from its dedicated button", () => {
  assert.ok(downloads.includes("web_install.requestInstall()"));
  assert.ok(downloads.includes("_requestDeviceInstall(context)"));
  assert.ok(downloads.includes("onPressed: () => _requestDeviceInstall(context)"));
  assert.ok(webBridge.includes("_requestInstall().toDart"));
  assert.ok(webBridge.includes("JSPromise<JSString> _requestInstall()"));
});

test("PWA option opens the web application directly instead of showing installation help", () => {
  assert.ok(downloads.includes("onPressed: () => _openPwa(context)"));
  assert.ok(prompt.includes("openPwa()"));
  assert.ok(prompt.includes('window.location.assign(window.location.origin + "/")'));
});

test("native Android and iOS controls remain visible and strictly disabled while frozen", () => {
  assert.equal(downloads.split("onPressed: null").length - 1, 2);
  assert.ok(downloads.includes("Android APK — frozen pending the Android phase"));
  assert.ok(downloads.includes("iOS — frozen pending the iOS phase"));
  assert.ok(downloads.includes("onPressed: () => _openPwa(context)"));
  assert.ok(downloads.includes("onPressed: () => _requestDeviceInstall(context)"));
});

test("browser install guidance and standalone detection are present", () => {
  assert.ok(prompt.includes('return "android-menu"'));
  assert.ok(prompt.includes('return isIosSafari() ? "ios-safari" : "ios-browser-share"'));
  assert.ok(prompt.includes("iosOther:"));
  assert.ok(prompt.includes('return "desktop-menu"'));
  assert.ok(prompt.includes("isStandalone()"));
  assert.ok(downloads.includes("x_mood_WEB_APP_URL"));
});

test("manifest icons and referenced PNG assets are valid and present", () => {
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
  for (const icon of manifest.icons) {
    assert.equal(icon.type, "image/png");
    assert.ok(icon.src.endsWith(".png"));
    const file = path.join(root, "web", icon.src.slice(1));
    assert.ok(fs.existsSync(file), "Missing PWA icon asset: " + icon.src);
    assert.ok(fs.statSync(file).size > 100, "PWA icon is unexpectedly empty: " + icon.src);
  }
  assert.ok(html.includes('<link rel="icon" href="/icons/x-mood-192.png"'));
  assert.ok(html.includes('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"'));
});

test("current executive baseline and decision register govern distribution and install behavior", () => {
  assert.ok(baseline.includes("official website"));
  assert.ok(baseline.includes("beforeinstallprompt"));
  assert.ok(baseline.includes("complete original X-MOOD PLATFORM logo"));
  assert.ok(decisions.includes("official website"));
  assert.ok(decisions.includes("PWA option"));
});

test("background notifications use the current generated PWA PNG icon", () => {
  const serviceWorker = fs.readFileSync(
    path.join(root, "web/firebase-messaging-sw.js"),
    "utf8",
  );
  assert.ok(serviceWorker.includes("icon: '/icons/x-mood-192.png'"));
});

test("Persistent PWA service worker replaces Flutter's self-unregistering legacy worker", () => {
  const worker = fs.readFileSync(path.join(root, "web/firebase-messaging-sw.js"), "utf8");
  assert.ok(bootstrap.includes("{{flutter_js}}"));
  assert.ok(bootstrap.includes("{{flutter_build_config}}"));
  assert.ok(bootstrap.includes("_flutter.loader.load();"));
  assert.ok(!bootstrap.includes("serviceWorkerSettings"));
  assert.ok(!bootstrap.includes("flutter_service_worker.js"));
  assert.ok(html.includes('navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/" })'));
  assert.ok(worker.includes('self.addEventListener("fetch"'));
  assert.ok(worker.includes("self.clients.claim()"));
  assert.ok(worker.includes('url.pathname.startsWith("/__/")'));
  assert.ok(worker.includes('"/assets/"'));
  assert.ok(worker.includes('"/canvaskit/"'));
  assert.ok(worker.includes('"/icons/"'));
  assert.ok(worker.includes("XMOOD_OFFLINE_URL"));
  assert.ok(offline.includes("الاتصال بالإنترنت مطلوب"));
  assert.ok(offline.includes("An internet connection is required"));
  assert.ok(offline.includes("Une connexion Internet est nécessaire"));
  assert.ok(offline.includes("Se necesita conexión a Internet"));
});
