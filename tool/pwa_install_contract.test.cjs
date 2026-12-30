const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.resolve(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const html = read("web/index.html");
const prompt = read("web/install-prompt.js");
const manifest = JSON.parse(read("web/manifest.json"));
const downloads = read("lib/widgets/x_mood_app_downloads.dart");
const bridge = read("lib/services/web_install_prompt_web.dart");
const baseline = read("docs/governance/CURRENT_EXECUTIVE_BASELINE.md");
const decisions = read("docs/governance/DECISION_REGISTER.md");

test("Dart and JavaScript install bridge names match", () => {
  for (const name of ["xMoodRequestInstall", "xMoodOpenPwa", "xMoodHasInstallPrompt", "xMoodIsInstalled"]) {
    assert.ok(bridge.includes(name));
    assert.ok(prompt.includes("window." + name));
  }
});

test("Native prompt is invoked synchronously in the user click call stack", () => {
  const call = prompt.indexOf("promptResult = event.prompt();");
  const promise = prompt.indexOf("promptInFlight = Promise.resolve(promptResult)", call);
  assert.ok(call > 0 && promise > call);
  assert.ok(!prompt.slice(prompt.lastIndexOf("function requestInstall()"), call).includes("await "));
  assert.ok(prompt.includes('window.addEventListener("beforeinstallprompt"'));
  assert.ok(prompt.includes('window.addEventListener("appinstalled"'));
});

test("Already-installed PWA detection suppresses browser-menu instructions", () => {
  assert.ok(manifest.related_applications.some((app) => app.platform === "webapp" && app.url === "https://x-mood-platform.web.app/manifest.json" && app.id === "https://x-mood-platform.web.app/"));
  assert.equal(manifest.prefer_related_applications, false);
  assert.ok(prompt.includes("navigator.getInstalledRelatedApps"));
  assert.ok(prompt.includes('return "already-installed"'));
  assert.ok(downloads.includes("المنصة مثبتة بالفعل"));
  assert.ok(downloads.includes("already installed"));
});

test("Both visible PWA entries request installation or truthful guidance", () => {
  assert.ok(downloads.includes("PWA — install or view installation guidance"));
  assert.ok(downloads.includes("Install the platform on my device"));
  assert.equal((downloads.match(/onPressed: \(\) => _requestDeviceInstall\(context\)/g) || []).length, 2);
  assert.ok(downloads.includes("_installPromptAvailable"));
  assert.ok(downloads.includes("Direct installation is available in this browser"));
  assert.ok(downloads.includes("Android APK — unavailable until a signed, verified Release artifact is available"));
  assert.ok(!downloads.includes("frozen pending the Android phase"));
  assert.ok(downloads.includes("iOS — distribution is not ready yet"));
  assert.ok(!downloads.includes("frozen pending the iOS phase"));
  assert.ok(!prompt.includes("showAutomaticPrompt"));
  assert.ok(!prompt.includes('position:"fixed"'));
});

test("Branded dark startup shell and install listener load before Flutter", () => {
  assert.ok(html.indexOf('<script src="/install-prompt.js"></script>') < html.indexOf('<script src="flutter_bootstrap.js" async></script>'));
  assert.ok(/navigator\.serviceWorker\s*\.register\("\/firebase-messaging-sw\.js",\s*\{\s*scope:\s*"\/"\s*\}\)/.test(html));
  assert.ok(html.includes('id="x-mood-web-bootstrap"'));
  assert.ok(html.includes('window.addEventListener("flutter-first-frame"'));
  assert.match(html, /background: #0a0e20;/i);
});

test("Localized browser guidance remains present", () => {
  assert.ok(downloads.includes("Add to Home Screen"));
  assert.ok(downloads.includes("Add to Dock"));
  assert.ok(baseline.includes("getInstalledRelatedApps"));
  assert.ok(baseline.includes("الموقع الرسمي"));
  assert.ok(decisions.includes("PWA option"));
});

test("official public URL is canonical and strips external tracking identifiers", () => {
  assert.ok(html.includes('<link rel="canonical" href="https://x-mood-platform.web.app/">'));
  assert.ok(html.includes('<meta name="referrer" content="no-referrer">'));
  assert.ok(html.includes('/^utm_[a-z0-9_]+$/i.test(key)'));
  assert.ok(html.includes('/chatgpt|openai/i.test(key)'));
  assert.ok(html.includes('/chatgpt|openai/i.test(value)'));
  assert.ok(html.includes('window.history.replaceState'));
  assert.ok(manifest.related_applications.some((app) =>
    app.platform === "webapp" &&
    app.url === "https://x-mood-platform.web.app/manifest.json" &&
    app.id === "https://x-mood-platform.web.app/"
  ));
});

test("tracking cleanup preserves the exact original Firebase/OAuth authentication envelope", () => {
  const vm = require("node:vm");
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(match => match[1]).find(code => code.includes("currentUrl = new URL"));
  assert.ok(script);
  const execute = raw => {
    const writes = [];
    vm.runInNewContext(script, {
      URL, URLSearchParams, Set, document: { title: "X-MOOD PLATFORM" },
      window: { location: { href: raw }, history: {
        state: null, replaceState: (...args) => writes.push(args[2]),
      } },
    });
    return writes;
  };
  const site = "https://x-mood-platform.web.app";
  const authLinks = [
    site + "/?mode=signIn&apiKey=fixture&oobCode=AbCopenaiXyZ&xmp_intent=123chatgpt456",
    site + "/?mode=signIn&oobCode=bad&oobCode=chatgpt&xmp_intent=fixture",
    site + "/?mode=signIn&continueUrl=https%3A%2F%2Fx-mood-platform.web.app%2F%3Futm_source%3Dchatgpt",
    site + "/?code=chatgptOpaque&state=OpenAIState&utm_source=external",
    site + "/#access_token=chatgptOpaque&state=fixture",
    site + "/__/auth/handler?eventId=chatgptOpaque",
  ];
  for (const link of authLinks) assert.deepEqual(execute(link), []);
  assert.deepEqual(execute(site + "/?utm_source=chatgpt&lang=ar"), ["/?lang=ar"]);
  assert.deepEqual(execute(site + "/?lang=ar"), []);
});

test("Runtime Flutter rendering failures are surfaced instead of silent grey placeholders", () => {
  const main = read("lib/main.dart");
  assert.ok(main.includes("FlutterError.onError"));
  assert.ok(main.includes("FlutterError.dumpErrorToConsole"));
  assert.ok(main.includes("PlatformDispatcher.instance.onError"));
  assert.ok(main.includes("ErrorWidget.builder"));
  assert.ok(main.includes("UI_RENDER_ERROR"));
  assert.ok(main.includes("_runtimeErrorNotice"));
  assert.ok(main.includes("String _safeRuntimeStack(StackTrace? stackTrace)"));
  assert.ok(main.includes("_safeRuntimeStack(details.stack)"));
  assert.ok(main.includes("package:x_mood_platform/"));
  assert.ok(main.includes("SelectableText("));
});

test("PWA install-state and prompt bridge failures are contained without breaking the landing page", () => {
  assert.ok(downloads.includes("Future<void> _refreshInstallState() async {"));
  assert.ok(downloads.includes("Future<void> _requestDeviceInstall(BuildContext context) async {"));
  assert.ok(downloads.includes("PWA install-state check failed"));
  assert.ok(downloads.includes("PWA install request failed"));
});


test("Firebase bootstrap failure screen exposes a sanitized diagnostic instead of hiding the root exception", () => {
  const main = read("lib/main.dart");
  assert.ok(main.includes("Firebase initialization diagnostic:"));
  assert.ok(main.includes("_safeRuntimeErrorMessage(_initializationError!)"));
  assert.ok(main.includes("SelectableText("));
});


test("Runtime stack diagnostics recognize the actual Dart package and retain browser frames", () => {
  const main = read("lib/main.dart");
  assert.match(main, /\.split\('\\n'\)/);
  assert.match(main, /package:x_mood_app\//);
  assert.match(main, /main\.dart\.js/);
  assert.match(main, /visibleFrames\.join\('\\n'\)/);
  assert.doesNotMatch(main, /APP_FRAME_NOT_FOUND/);
});

test("First Flutter frame is not blocked on local language or theme preferences", () => {
  const main = read("lib/main.dart");
  const runApp = main.indexOf("runApp(const x_moodPlatformApp());");
  const preferenceInit = main.indexOf("unawaited(_initializeLocalPreferences());");
  const helper = main.indexOf("Future<void> _initializeLocalPreferences() async");
  assert.ok(runApp >= 0 && preferenceInit > runApp && helper > preferenceInit);
  assert.ok(main.includes("AppLanguageService.initialize("));
  assert.ok(main.includes("AppThemeService.initialize()"));
});

test("official web fallback defaults to and enforces the branded origin", () => {
  assert.ok(downloads.includes("static const officialWebAppUrl = 'https://x-mood-platform.web.app/';"));
  assert.ok(downloads.includes("defaultValue: officialWebAppUrl"));
  assert.ok(downloads.includes("candidate.host != official.host"));
  assert.ok(downloads.includes("return official;"));
  assert.ok(!downloads.includes("Uri.tryParse(Uri.base.origin)"));
});
