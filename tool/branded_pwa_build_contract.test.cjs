const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.resolve(__dirname, "..", "build", "web");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const exists = (name) => fs.existsSync(path.join(root, name));

test("branded build uses the exact canonical PWA origin and generated production messaging config", () => {
  const html = read("index.html");
  const manifest = JSON.parse(read("manifest.json"));
  assert.ok(html.includes('<link rel="canonical" href="https://x-mood-platform.web.app/">'));
  assert.ok(manifest.related_applications.some((app) => app.url === "https://x-mood-platform.web.app/manifest.json" && app.id === "https://x-mood-platform.web.app/"));
  const worker = read("firebase-messaging-sw.js");
  assert.ok(worker.includes("importScripts('/firebase-web-config.js')"));
  assert.ok(!worker.includes("importScripts('/__/firebase/init.js')"));
  assert.ok(exists("firebase-web-config.js"), "Missing verified production Firebase Web config for worker");
  const src = read("firebase-web-config.js");
  const match = src.match(/^self\.XMOOD_FIREBASE_WEB_CONFIG = Object\.freeze\((.*)\);\s*$/);
  assert.ok(match, "Invalid generated Firebase Web config format");
  const config = JSON.parse(match[1]);
  assert.equal(config.projectId, "mawda-app-2026");
  assert.equal(config.appId, "1:697303475139:web:8869603bda6f1a3c3ed376");
  assert.equal(config.messagingSenderId, "697303475139");
  assert.equal(config.authDomain, "mawda-app-2026.firebaseapp.com");
  assert.ok(/^AIza[A-Za-z0-9_-]{30,}$/.test(config.apiKey), "Malformed client configuration");
});
