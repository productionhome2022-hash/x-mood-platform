const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "web/index.html"), "utf8");
const prompt = fs.readFileSync(path.join(root, "web/install-prompt.js"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "web/manifest.json"), "utf8"));

test("PWA install prompt uses valid, matching CSS and DOM class names", () => {
  const classes = [
    "x-mood-install-panel",
    "x-mood-install-copy",
    "x-mood-install-action",
    "x-mood-install-close",
    "x-mood-install-help",
  ];
  assert.ok(prompt.includes('panel.className = "x-mood-install-panel"'));
  for (const className of classes) {
    assert.ok(html.includes("." + className), "Missing CSS selector: " + className);
    assert.ok(prompt.includes('class="' + className + '"') ||
      prompt.includes('className = "' + className + '"'),
      "Missing DOM class: " + className);
    if (["x-mood-install-close", "x-mood-install-action", "x-mood-install-help"].includes(className)) {
      assert.ok(prompt.includes('querySelector(".' + className + '")'),
        "Missing matching DOM query: " + className);
    }
  }
});

test("PWA install animation uses a valid matching identifier", () => {
  assert.ok(html.includes("@keyframes x-mood-install-in"));
  assert.ok(html.includes("animation:x-mood-install-in"));
  assert.ok(prompt.includes("x-mood-install-prompt-dismissed-until"));
});

test("manifest, favicon and iOS home-screen metadata use generated PNG assets", () => {
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
  for (const icon of manifest.icons) {
    assert.ok(icon.type === "image/png", "PWA install icons must be PNG");
    assert.ok(icon.src.endsWith(".png"), "PWA install icon must be PNG: " + icon.src);
    if (icon.purpose === "maskable") {
      assert.ok(icon.src.endsWith("x-mood-512-maskable.png"), "Maskable PWA icon must use its safe-zone asset");
    }
    const file = path.join(root, "web", icon.src.slice(1));
    assert.ok(fs.existsSync(file), "Missing PWA icon asset: " + icon.src);
    assert.ok(fs.statSync(file).size > 100, "PWA icon is unexpectedly empty: " + icon.src);
  }
  assert.ok(html.includes('<link rel="icon" href="/icons/x-mood-192.png"'));
  assert.ok(html.includes('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"'));
  assert.ok(fs.existsSync(path.join(root, "web/icons/apple-touch-icon.png")));
});

test("background notifications use the current generated PWA PNG icon", () => {
  const serviceWorker = fs.readFileSync(
    path.join(root, "web/firebase-messaging-sw.js"),
    "utf8",
  );
  assert.ok(serviceWorker.includes("icon: '/icons/x-mood-192.png'"));
});
