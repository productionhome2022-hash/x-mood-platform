const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const exists = (relative) => fs.existsSync(path.join(root, relative));
const packageId = "com.mawdda.platform.app";

test("Android and iOS retain the approved native application identity", () => {
  const gradle = read("android/app/build.gradle.kts");
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  const activity = read("android/app/src/main/kotlin/com/mawdda/platform/app/MainActivity.kt");
  const xcode = read("ios/Runner.xcodeproj/project.pbxproj");
  assert.ok(gradle.includes(`namespace = "${packageId}"`));
  assert.ok(gradle.includes(`applicationId = "${packageId}"`));
  assert.match(activity, /package com\\.mawdda\\.platform\\.app/);
  assert.match(xcode, /PRODUCT_BUNDLE_IDENTIFIER = com\\.mawdda\\.platform\\.app;/);
  assert.match(manifest, /android:label="X-MOOD PLATFORM"/);
  assert.doesNotMatch(manifest, /android:label="X-MOOD PLATFORM 2026"/);
  const infoPlist = read("ios/Runner/Info.plist");
  assert.ok(infoPlist.includes("<key>CFBundleDisplayName</key>"));
  assert.ok(infoPlist.includes("<string>X-MOOD PLATFORM</string>"));
});

test("non-production Firebase native registrations remain bound to the approved package", () => {
  const android = JSON.parse(read("android/app/google-services.json"));
  assert.equal(android.client[0].client_info.android_client_info.package_name, packageId);
  const ios = read("ios/Runner/GoogleService-Info.plist");
  assert.ok(ios.includes("<key>BUNDLE_ID</key>"));
  assert.ok(ios.includes("<string>com.mawdda.platform.app</string>"));
});

test("native launcher icon catalogs reference files that exist", () => {
  for (const density of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
    const icon = "android/app/src/main/res/mipmap-" + density + "/ic_launcher.png";
    assert.ok(exists(icon), "Missing Android launcher icon: " + icon);
  }
  const catalogPath = "ios/Runner/Assets.xcassets/AppIcon.appiconset/Contents.json";
  const catalog = JSON.parse(read(catalogPath));
  assert.ok(catalog.images.length >= 1);
  for (const image of catalog.images) {
    assert.ok(image.filename, "Every iOS app icon entry must name an asset");
    assert.ok(exists("ios/Runner/Assets.xcassets/AppIcon.appiconset/" + image.filename),
      "Missing iOS app icon asset: " + image.filename);
  }
});

test("PWA icons resolve to the approved complete logo asset", () => {
  const manifest = JSON.parse(read("web/manifest.json"));
  assert.equal(manifest.name, "X-MOOD PLATFORM");
  assert.equal(manifest.short_name, "X-MOOD PLATFORM");
  for (const icon of manifest.icons) {
    assert.ok(exists("web/" + icon.src.replace(/^\\//, "")), "Missing PWA icon: " + icon.src);
  }
  for (const iconPath of ["web/icons/x-mood-192.svg", "web/icons/x-mood-512.svg"]) {
    const svg = read(iconPath);
    assert.match(svg, /<title[^>]*>X-MOOD PLATFORM<\\/title>/);
    assert.match(svg, /\\/assets\\/assets\\/Xmodule%20platform%20logo%20web\\.webp/);
  }
  assert.ok(exists("assets/Xmodule platform logo web.webp"));
  assert.ok(exists("assets/Xmodule platform symbol web.webp"));
});

test("iOS distribution remains informational and does not require Apple signing credentials", () => {
  const downloads = read("lib/widgets/x_mood_app_downloads.dart");
  assert.match(downloads, /تطبيق iOS الأصلي غير متاح للتنزيل حالياً/);
  assert.match(downloads, /x_mood_WEB_APP_URL/);
  assert.match(downloads, /candidate\\.scheme\\.toLowerCase\\(\\) != 'https'/);
});
