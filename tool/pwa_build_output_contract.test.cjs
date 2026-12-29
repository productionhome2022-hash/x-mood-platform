const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const repoRoot = path.resolve(__dirname, "..");
const flutterCiWorkflow = fs.readFileSync(path.join(repoRoot, ".github/workflows/flutter-ci.yml"), "utf8");
const buildWorkflow = fs.readFileSync(path.join(repoRoot, ".github/workflows/execution-verification-gate.yml"), "utf8");
const hostingWorkflow = fs.readFileSync(path.join(repoRoot, ".github/workflows/firebase-hosting-merge.yml"), "utf8");


const output = path.resolve(__dirname, "..", "build", "web");
const exists = relative => fs.existsSync(path.join(output, relative));
const read = relative => fs.readFileSync(path.join(output, relative), "utf8");

test("Flutter Web release output contains the executable application shell", () => {
  assert.ok(exists("index.html"), "Missing built Web index.html");
  assert.ok(exists("flutter_bootstrap.js"), "Missing Flutter web bootstrap");
  assert.ok(exists("main.dart.js") || exists("main.dart.wasm"), "Missing compiled Flutter web entry point");
  const html = read("index.html");
  assert.ok(html.includes("flutter_bootstrap.js"), "Built index does not reference Flutter bootstrap");
  assert.ok(html.includes("manifest.json"), "Built index does not reference the PWA manifest");
});

test("built PWA manifest preserves standalone identity and valid icon assets", () => {
  assert.ok(exists("manifest.json"), "Missing built PWA manifest");
  const manifest = JSON.parse(read("manifest.json"));
  assert.equal(manifest.name, "X-MOOD PLATFORM");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);
  for (const icon of manifest.icons) {
    const relative = icon.src.replace(/^\//, "");
    assert.ok(exists(relative), "Missing built PWA icon: " + icon.src);
    const bytes = fs.readFileSync(path.join(output, relative));
    assert.equal(bytes.readUInt32BE(0), 0x89504e47, "Invalid PNG signature: " + icon.src);
    assert.equal(bytes.readUInt32BE(16), Number(icon.sizes.split("x")[0]), "Incorrect icon width: " + icon.src);
    assert.equal(bytes.readUInt32BE(20), Number(icon.sizes.split("x")[1]), "Incorrect icon height: " + icon.src);
  }
});

test("built install prompt and Firebase background messaging worker are included", () => {
  assert.ok(exists("install-prompt.js"), "Missing built PWA install prompt");
  assert.ok(read("install-prompt.js").includes("beforeinstallprompt"));
  assert.ok(exists("firebase-messaging-sw.js"), "Missing Firebase background messaging worker");
});

test("all Web/PWA release builds disable the legacy Flutter service worker", () => {
  assert.ok(buildWorkflow.includes("flutter build web --release --pwa-strategy=none"));
  assert.ok(!flutterCiWorkflow.includes("flutter build web --release"));
  assert.ok(!hostingWorkflow.includes("flutter build web --release"));
});

test("built output uses the persistent combined PWA/Firebase worker, not Flutter's unregistering worker", () => {
  assert.ok(exists("firebase-messaging-sw.js"), "Missing persistent PWA/Firebase worker");
  assert.ok(exists("offline.html"), "Missing safe offline fallback page");
  const bootstrap = read("flutter_bootstrap.js");
  const worker = read("firebase-messaging-sw.js");
  const html = read("index.html");
  const loaderCall = bootstrap.match(/_flutter\.loader\.load\(([\s\S]*?)\);/);
  assert.ok(loaderCall, "Built bootstrap must invoke FlutterLoader.load");
  assert.ok(!/serviceWorkerSettings\s*:/.test(loaderCall[1]), "Flutter legacy service-worker settings must not be passed to FlutterLoader.load");
  assert.ok(!/serviceWorkerVersion\s*:/.test(loaderCall[1]), "Flutter legacy service-worker version must not be passed to FlutterLoader.load");
  assert.ok(!/navigator\.serviceWorker\.register\(\s*["']flutter_service_worker\.js/.test(bootstrap), "Flutter legacy worker must not be registered");
  assert.ok(bootstrap.includes("_flutter.loader.load();"), "Custom bootstrap must load Flutter");
  assert.match(html, /navigator\.serviceWorker\s*\.register\(\s*["']\/firebase-messaging-sw\.js["']\s*,\s*\{\s*scope:\s*["']\/["']\s*\}\s*\)/, "Built index must register the persistent Firebase worker at the root scope");
  assert.ok(worker.includes('self.addEventListener("fetch"'));
  assert.ok(worker.includes("self.clients.claim()"));
});

test("built output keeps a branded dark bootstrap shell and early native install bridge", () => {
  const html = read("index.html");
  assert.ok(html.includes('id="x-mood-web-bootstrap"'), "Missing branded pre-Flutter bootstrap shell");
  assert.ok(html.includes('window.addEventListener("flutter-first-frame"'), "Bootstrap shell must close after Flutter's first frame");
  assert.ok(html.includes('<script src="/install-prompt.js"></script>'), "Install event handler must load before Flutter");
  assert.ok(html.indexOf('<script src="/install-prompt.js"></script>') < html.indexOf('<script src="flutter_bootstrap.js" async></script>'));
  assert.ok(html.includes("background: #071A2B"), "The first-frame surface must not flash white");
});
