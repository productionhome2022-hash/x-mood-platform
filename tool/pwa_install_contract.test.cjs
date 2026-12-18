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
const downloads = fs.readFileSync(path.join(root, "lib/widgets/x_mood_app_downloads.dart"), "utf8");
const login = fs.readFileSync(path.join(root, "lib/screens/login_screen.dart"), "utf8");
const webBridge = fs.readFileSync(path.join(root, "lib/services/web_install_prompt_web.dart"), "utf8");
const baseline = fs.readFileSync(path.join(root, "docs/governance/CURRENT_EXECUTIVE_BASELINE.md"), "utf8");
const decisions = fs.readFileSync(path.join(root, "docs/governance/DECISION_REGISTER.md"), "utf8");

test("JavaScript install bridge names exactly match the Dart interop bindings", () => {
  assert.ok(webBridge.includes("@JS('window.xMoodRequestInstall')"));
  assert.ok(webBridge.includes("@JS('window.xMoodOpenPwa')"));
  assert.ok(prompt.includes("window.xMoodRequestInstall = () => window.XMoodInstall.requestInstall();"));
  assert.ok(prompt.includes("window.xMoodOpenPwa = () => window.XMoodInstall.openPwa();"));
  assert.ok(!prompt.includes("window.xmoodRequestInstall"));
  assert.ok(!prompt.includes("window.xmoodOpenPwa"));
});

test("PWA install is event-driven and never injects a floating or fixed overlay", () => {
  assert.ok(prompt.includes('window.addEventListener("beforeinstallprompt"'));
  assert.ok(prompt.includes("event.preventDefault()"));
  assert.ok(prompt.includes("await event.prompt()"));
  assert.ok(prompt.includes("await event.userChoice"));
  assert.ok(prompt.includes('window.addEventListener("appinstalled"'));
  assert.ok(prompt.includes("function requestInstall()"));
  assert.ok(!prompt.includes("showAutomaticPrompt"));
  assert.ok(!prompt.includes("x-mood-install-prompt"));
  assert.ok(!prompt.includes("sessionStorage"));
  assert.ok(!prompt.includes("setTimeout"));
  assert.ok(!prompt.includes('position:"fixed"'));
  assert.ok(!prompt.includes('role", "dialog"'));
  assert.ok(downloads.includes("no floating prompt covers the page"));
});

test("The in-flow PWA option is the only active distribution action; native routes remain frozen", () => {
  assert.ok(downloads.includes("onPressed: () => _openPwa(context)"));
  assert.ok(downloads.includes("PWA — use and install the web app"));
  assert.equal(downloads.split("onPressed: null").length - 1, 2);
  assert.ok(downloads.includes("Android APK — frozen"));
  assert.ok(downloads.includes("iOS — frozen"));
  assert.ok(!downloads.includes("_requestDeviceInstall"));
  assert.ok(!downloads.includes("Install the platform on my device"));
  assert.ok(downloads.includes("web_install.requestInstall()"));
  assert.ok(downloads.includes("web_install.openPwa()"));
});

test("Distribution options are nested in the login card, and the pre-auth design has full navigation and five features", () => {
  const start = login.indexOf("Widget _buildLoginCard()");
  const end = login.indexOf("@override\n  Widget build(BuildContext context)", start);
  assert.ok(start >= 0 && end > start);
  assert.ok(login.slice(start, end).includes("MawddaAppDownloads()"));
  assert.ok(!login.slice(end).includes("MawddaAppDownloads()"));
  assert.ok(login.includes("_buildPreAuthNavigationBar()"));
  assert.ok(login.includes("_featuresKey"));
  assert.ok(login.includes("Gift economy"));
  assert.ok(login.includes("Integrated media ecosystem"));
});

test("PWA browser guidance and standalone detection are present", () => {
  assert.ok(prompt.includes('return "android-menu"'));
  assert.ok(prompt.includes('return isIosSafari() ? "ios-safari" : "ios-browser-share"'));
  assert.ok(prompt.includes("isStandalone()"));
  assert.ok(downloads.includes("x_mood_WEB_APP_URL"));
  assert.ok(downloads.includes("ios-safari"));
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

test("Current baseline and decision register govern distribution and install behavior", () => {
  assert.ok(baseline.includes("official website"));
  assert.ok(baseline.includes("beforeinstallprompt"));
  assert.ok(baseline.includes("complete original X-MOOD PLATFORM logo"));
  assert.ok(decisions.includes("official website"));
  assert.ok(decisions.includes("PWA option"));
});

test("Background notifications use the current generated PWA PNG icon", () => {
  const serviceWorker = fs.readFileSync(path.join(root, "web/firebase-messaging-sw.js"), "utf8");
  assert.ok(serviceWorker.includes("icon: '/icons/x-mood-192.png'"));
});

test("Persistent service worker replaces Flutter's self-unregistering legacy worker", () => {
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
