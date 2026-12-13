const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const exists = (relative) => fs.existsSync(path.join(root, relative));
const packageId = "com.mawdda.platform.app";

test("Android and iOS retain the approved native application identity and display name", () => {
  const gradle = read("android/app/build.gradle.kts");
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  const activity = read("android/app/src/main/kotlin/com/mawdda/platform/app/MainActivity.kt");
  const xcode = read("ios/Runner.xcodeproj/project.pbxproj");
  const infoPlist = read("ios/Runner/Info.plist");
  assert.ok(gradle.includes('namespace = "' + packageId + '"'));
  assert.ok(gradle.includes('applicationId = "' + packageId + '"'));
  assert.ok(activity.includes("package " + packageId));
  assert.ok(xcode.includes("PRODUCT_BUNDLE_IDENTIFIER = " + packageId + ";"));
  assert.ok(manifest.includes('android:label="X-MOOD PLATFORM"'));
  assert.ok(!manifest.includes('android:label="X-MOOD PLATFORM 2026"'));
  assert.ok(infoPlist.includes("<key>CFBundleDisplayName</key>"));
  assert.ok(infoPlist.includes("<string>X-MOOD PLATFORM</string>"));
});

test("non-production Firebase native registrations remain bound to the approved package", () => {
  const android = JSON.parse(read("android/app/google-services.json"));
  assert.equal(android.client[0].client_info.android_client_info.package_name, packageId);
  const ios = read("ios/Runner/GoogleService-Info.plist");
  assert.ok(ios.includes("<key>BUNDLE_ID</key>"));
  assert.ok(ios.includes("<string>" + packageId + "</string>"));
});

test("native launcher icon catalogs reference files that exist", () => {
  for (const density of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
    const icon = "android/app/src/main/res/mipmap-" + density + "/ic_launcher.png";
    assert.ok(exists(icon), "Missing Android launcher icon: " + icon);
  }
  const catalogPath = "ios/Runner/Assets.xcassets/AppIcon.appiconset/Contents.json";
  const catalog = JSON.parse(read(catalogPath));
  assert.ok(catalog.images.length >= 1);
  for (const entry of catalog.images) {
    assert.ok(entry.filename, "Every iOS app icon entry must name an asset");
    assert.ok(exists("ios/Runner/Assets.xcassets/AppIcon.appiconset/" + entry.filename),
      "Missing iOS app icon asset: " + entry.filename);
  }
});

test("all generated native and PWA icons derive from the complete approved logo", () => {
  const manifest = JSON.parse(read("web/manifest.json"));
  assert.equal(manifest.name, "X-MOOD PLATFORM");
  assert.equal(manifest.short_name, "X-MOOD PLATFORM");
  for (const icon of manifest.icons) {
    assert.ok(icon.src.startsWith("/"));
    assert.ok(exists("web/" + icon.src.slice(1)), "Missing PWA icon: " + icon.src);
  }
  for (const iconPath of ["web/icons/x-mood-192.svg", "web/icons/x-mood-512.svg"]) {
    const svg = read(iconPath);
    assert.ok(svg.includes("X-MOOD PLATFORM"));
    assert.ok(svg.includes("/assets/assets/Xmodule%20platform%20logo%20web.webp"));
  }
  assert.ok(exists("web/icons/x-mood-192.png"));
  assert.ok(exists("web/icons/x-mood-512.png"));
  assert.ok(exists("web/icons/x-mood-512-maskable.png"));
  const standardPwaIcon = fs.readFileSync(path.join(root, "web/icons/x-mood-512.png"));
  const maskablePwaIcon = fs.readFileSync(path.join(root, "web/icons/x-mood-512-maskable.png"));
  assert.notDeepEqual(maskablePwaIcon, standardPwaIcon, "Maskable PWA icon must use its own safe-zone composition");
  assert.ok(exists("web/icons/apple-touch-icon.png"));
  const generator = read("tool/generate_native_app_icons.py");
  assert.ok(generator.includes('SOURCE = ROOT / "assets" / "Xmodule platform logo web.webp"'));
  assert.ok(generator.includes("complete supplied logo"));
  assert.ok(!generator.includes('SOURCE = ROOT / "assets" / "Xmodule platform symbol web.webp"'));
  assert.ok(exists("assets/Xmodule platform logo web.webp"));
  assert.ok(exists("assets/Xmodule platform symbol web.webp"));
});

test("Android APK distribution is restricted to the same official website origin", () => {
  const downloads = read("lib/widgets/x_mood_app_downloads.dart");
  assert.ok(downloads.includes("final officialWebsite = _webFallbackUri;"));
  assert.ok(downloads.includes("apkUri.host.toLowerCase() == officialWebsite.host.toLowerCase()"));
  assert.ok(downloads.includes("isApprovedAndroidDownloadUrl(androidUrl, androidAllowedHosts)"));
});

test("iOS distribution remains informational and web fallback accepts HTTPS only", () => {
  const downloads = read("lib/widgets/x_mood_app_downloads.dart");
  assert.ok(downloads.includes("تطبيق iOS الأصلي قريباً سيكون جاهزاً للتنزيل وتجربة المستخدمين."));
  assert.ok(downloads.includes("x_mood_WEB_APP_URL"));
  assert.ok(downloads.includes("candidate.scheme.toLowerCase() != 'https'"));
});
