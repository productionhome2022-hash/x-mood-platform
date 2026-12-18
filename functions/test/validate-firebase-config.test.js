const test = require("node:test");
const assert = require("node:assert/strict");
const { validateFirebaseConfiguration } = require("../scripts/validate-firebase-config.cjs");

const projectId = "mawda-app-2026";
const nonprodProjectId = "mawda-platform-nonprod-2026";
const webAppId = "1:697303475139:web:8869603bda6f1a3c3ed376";
const productionApps = {
  android: { appId: "1:697303475139:android:0aad1a52d2276f273ed376", messagingSenderId: "697303475139" },
  ios: { appId: "1:697303475139:ios:7be58cfe1ac9c4c23ed376", messagingSenderId: "697303475139", iosBundleId: "com.mawdda.platform.app" },
};
const nonprodApps = {
  web: { appId: "1:12102454568:web:e5b292ae20b9a55ca2141d", messagingSenderId: "12102454568" },
  android: { appId: "1:12102454568:android:5f8907b71af845cfa2141d", messagingSenderId: "12102454568" },
  ios: { appId: "1:12102454568:ios:c03ae42bbcfca114a2141d", messagingSenderId: "12102454568", iosBundleId: "com.mawdda.platform.app" },
};
function options(project, apps, sender) {
  return Object.entries(apps).map(([platform, app]) => [
    "static const FirebaseOptions " + platform + " = FirebaseOptions(",
    "  apiKey: '[REDACTED_SECRET_MOVED_TO_ENV_OR_GITHUB_SECRETS]',",
    "  appId: '" + app.appId + "',",
    "  messagingSenderId: '" + app.messagingSenderId + "',",
    "  projectId: '" + project + "',",
    ...(platform === "ios" ? ["  iosBundleId: '" + app.iosBundleId + "',"] : []),
    "  );",
  ].join("\n")).join("\n");
}
const productionOptions = [
  "static const FirebaseOptions web = FirebaseOptions(",
  "  apiKey: '[REDACTED_SECRET_MOVED_TO_ENV_OR_GITHUB_SECRETS]',",
  "  appId: '" + webAppId + "',",
  "  messagingSenderId: '697303475139',",
  "  projectId: '" + projectId + "',",
  "  );",
  options(projectId, productionApps),
].join("\n");
const nonproductionOptions = options(nonprodProjectId, nonprodApps);
function validate(opts = productionOptions, nonprod = nonproductionOptions, alias = {}) {
  return validateFirebaseConfiguration({
    alias: { projects: { LOCKED_SUPER_OWNER_APPROVAL_REQUIRED: projectId, ...alias } },
    optionsSource: opts,
    expectedProjectId: projectId,
    expectedWebAppId: webAppId,
    expectedNativeApps: productionApps,
    nonprodOptionsSource: nonprod,
    expectedNonprodProjectId: nonprodProjectId,
    expectedNonprodApps: nonprodApps,
  });
}
test("accepts exact owner-reported Production and Non-production registrations", () => {
  assert.deepEqual(validate(), { valid: true, errors: [] });
});
test("accepts fail-closed Firebase CLI config with no default project", () => {
  assert.deepEqual(validate(productionOptions, nonproductionOptions), { valid: true, errors: [] });
});
test("rejects any implicit Firebase CLI default project", () => {
  const result = validate(productionOptions, nonproductionOptions, { default: nonprodProjectId });
  assert.ok(result.errors.includes("FIREBASE_CLI_DEFAULT_ALIAS_MUST_REMAIN_UNSET"));
});
test("rejects non-production app registrations reusing any Production App ID", () => {
  const result = validate(productionOptions, nonproductionOptions.replace(
    "1:12102454568:android:5f8907b71af845cfa2141d",
    "1:697303475139:android:0aad1a52d2276f273ed376",
  ));
  assert.ok(result.errors.includes("NONPRODUCTION_ANDROID_REUSES_PRODUCTION_APP_ID"));
});
test("rejects a Production default Firebase CLI target", () => {
  const result = validate(productionOptions, nonproductionOptions, { default: projectId });
  assert.ok(result.errors.includes("FIREBASE_CLI_DEFAULT_ALIAS_MUST_REMAIN_UNSET"));
});
test("rejects an incorrect locked Production project", () => {
  const result = validate(productionOptions, nonproductionOptions, { LOCKED_SUPER_OWNER_APPROVAL_REQUIRED: "wrong-project" });
  assert.ok(result.errors.includes("FIREBASE_PRODUCTION_PROJECT_LOCK_MISMATCH"));
});
test("rejects a Non-production project ID mismatch", () => {
  const result = validate(productionOptions, nonproductionOptions.replace(nonprodProjectId, projectId));
  assert.ok(result.errors.includes("NONPRODUCTION_WEB_PROJECT_MISMATCH"));
});
test("rejects the superseded Android Production App ID", () => {
  const result = validate(productionOptions.replace("1:697303475139:android:0aad1a52d2276f273ed376", "1:697303675139:android:0aa01a52d2276f273ed376"));
  assert.ok(result.errors.includes("FIREBASE_ANDROID_APP_ID_MISMATCH"));
});
test("rejects an incorrect iOS bundle identifier", () => {
  const result = validate(productionOptions.replace("com.mawdda.platform.app", "com.example.wrong"));
  assert.ok(result.errors.includes("FIREBASE_IOS_BUNDLE_ID_MISMATCH"));
});
test("rejects a Non-production registration reusing the Production Web App ID", () => {
  const result = validate(productionOptions, nonproductionOptions.replace("1:12102454568:web:e5b292ae20b9a55ca2141d", webAppId));
  assert.ok(result.errors.includes("NONPRODUCTION_WEB_APP_ID_MISMATCH"));
  assert.ok(result.errors.includes("NONPRODUCTION_WEB_REUSES_PRODUCTION_APP_ID"));
});

test("rejects unverified Production Storage bucket values", () => {
  const result = validate(productionOptions.replaceAll(
    "projectId: '" + projectId + "',",
    "projectId: '" + projectId + "',\n  storageBucket: 'mawda-app-2026.firebasestorage.app',",
  ));
  assert.ok(result.errors.includes("FIREBASE_WEB_STORAGE_BUCKET_UNVERIFIED"));
  assert.ok(result.errors.includes("FIREBASE_ANDROID_STORAGE_BUCKET_UNVERIFIED"));
  assert.ok(result.errors.includes("FIREBASE_IOS_STORAGE_BUCKET_UNVERIFIED"));
});
test("rejects any unverified Non-production Storage bucket value", () => {
  const result = validate(productionOptions, nonproductionOptions.replaceAll(
    "projectId: '" + nonprodProjectId + "',",
    "projectId: '" + nonprodProjectId + "',\n  storageBucket: 'unverified-nonprod-bucket',",
  ));
  assert.ok(result.errors.includes("NONPRODUCTION_WEB_STORAGE_BUCKET_UNVERIFIED"));
  assert.ok(result.errors.includes("NONPRODUCTION_ANDROID_STORAGE_BUCKET_UNVERIFIED"));
  assert.ok(result.errors.includes("NONPRODUCTION_IOS_STORAGE_BUCKET_UNVERIFIED"));
});

test("rejects superseded iOS and Web Production App IDs", () => {
  const oldIos = productionOptions.replace(
    "1:697303475139:ios:7be58cfe1ac9c4c23ed376",
    "1:697303675139:ios:7be58cfe1ac9c4c23ed376",
  );
  const oldWeb = oldIos.replace(
    "1:697303475139:web:8869603bda6f1a3c3ed376",
    "1:697303675139:web:8869603bda6f1a3c3e0376",
  );
  assert.ok(validate(oldIos).errors.includes("FIREBASE_IOS_APP_ID_MISMATCH"));
  assert.ok(validate(oldWeb).errors.includes("FIREBASE_WEB_APP_ID_MISMATCH"));
});


test("rejects the immediately preceding mis-transcribed Android App ID", () => {
  const incorrect = productionOptions.replace(
    "1:697303475139:android:0aad1a52d2276f273ed376",
    "1:697303475139:android:0aao1a5202276f273e0376",
  );
  assert.ok(validate(incorrect).errors.includes("FIREBASE_ANDROID_APP_ID_MISMATCH"));
});

test("rejects the immediately preceding mis-transcribed iOS App ID", () => {
  const incorrect = productionOptions.replace(
    "1:697303475139:ios:7be58cfe1ac9c4c23ed376",
    "1:697303475139:ios:7be58cfelac9c4c23e0376",
  );
  assert.ok(validate(incorrect).errors.includes("FIREBASE_IOS_APP_ID_MISMATCH"));
});
