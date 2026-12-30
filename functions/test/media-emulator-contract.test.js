const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "functions/package.json"), "utf8"));
const firebase = JSON.parse(fs.readFileSync(path.join(root, "firebase.json"), "utf8"));
const integration = fs.readFileSync(
  path.join(root, "functions/test/integration/media-callables.integration.test.js"),
  "utf8",
);
const mediaSource = fs.readFileSync(path.join(root, "functions/src/media.ts"), "utf8");
const functionsEntry = fs.readFileSync(path.join(root, "functions/src/index.ts"), "utf8");
const mediaPlaneSourcePath = path.join(root, "functions/src/x_mood_media_plane.ts");
const mediaPlaneTest = fs.readFileSync(
  path.join(root, "functions/test/x_mood_media_plane.test.js"),
  "utf8",
);

test("media integration targets the exact production project and is blocked until safe local injection", () => {
  const command = packageJson.scripts["test:media-integration"];
  const project = command.match(/--project\s+(\S+)/)?.[1];
  assert.equal(project, "mawda-app-2026");
  assert.match(command, /npx --no-install firebase emulators:exec/);
  assert.match(command, /--only firestore,storage/);
  assert.match(integration, /const MEDIA_TEST_PROJECT_ID = localRouting\.PROJECT_ID/);
  assert.match(integration, /requireInjectedAdminClient/);
  assert.match(integration, /requireVerifiedStorageBucket/);
  assert.doesNotMatch(integration, /GOOGLE_APPLICATION_CREDENTIALS|generateKeyPairSync/);
  assert.equal(firebase.emulators.firestore.host, "127.0.0.1");
  assert.equal(firebase.emulators.storage.host, "127.0.0.1");
  assert.ok(firebase.emulators?.firestore?.port);
  assert.ok(firebase.emulators?.storage?.port);
});

test("media module remains safe to import before Firebase Admin initialization", () => {
  assert.match(mediaSource, /const mediaDb = \(\) => getFirestore\(\)/);
  assert.match(mediaSource, /export const mediaBucket = \(\) => \{/);
  assert.match(integration, /require\("\.\.\/\.\.\/lib\/media"\)/);
  assert.ok(
    integration.indexOf('require("../../lib/media")') <
      integration.indexOf('require("firebase-admin/app")'),
    "media module must be imported before initializeApp is imported or called",
  );
});

test("scanner callback uses one valid HTTP header token across gateway, backend and emulator fixture", () => {
  const backend = fs.readFileSync(path.join(root, "functions/src/media.ts"), "utf8");
  const gateway = fs.readFileSync(path.join(root, "scanner/server.js"), "utf8");
  const liveProbe = fs.readFileSync(
    path.join(root, "functions/scripts/test-live-media-scanner-e2e.cjs"),
    "utf8",
  );
  const header = "x-x-mood-platform-scanner-signature";
  assert.match(header, /^[a-z0-9-]+$/);
  for (const source of [backend, gateway, liveProbe, integration]) {
    assert.ok(source.includes(header), "missing canonical scanner signature header");
    assert.doesNotMatch(source, /x-X-MOOD PLATFORM-scanner-signature/);
  }
});

test("all Firebase Emulator package scripts use exact production project IDs and guarded local CLI options", () => {
  const scripts = Object.entries(packageJson.scripts)
    .filter(([, command]) => /firebase emulators:(?:exec|start)/.test(command));
  assert.ok(scripts.length > 0, "at least one isolated emulator script must exist");
  for (const [name, command] of scripts) {
    const projects = [...command.matchAll(/--project\s+([^\s"']+)/g)].map((match) => match[1]);
    assert.equal(projects.length, 1, name + " must specify exactly one emulator project");
    assert.equal(projects[0], "mawda-app-2026", name + " must use the exact production project ID");
    assert.equal(packageJson.scripts["pre" + name], "node scripts/verify-local-emulator-launch.cjs");
    assert.ok(command.startsWith("node scripts/verify-local-emulator-launch.cjs && "), name + " must refuse direct npm --ignore-scripts launches");
    assert.doesNotMatch(
      command,
      /(?:^|\s)--(?:cwd|dir)(?:\s|=|$)/,
      name + " must not use unsupported --cwd/--dir flags",
    );
    assert.match(
      command,
      /--config\s+\.\.\/firebase\.json/,
      name + " must use the repository Firebase emulator configuration",
    );
    assert.match(command, /--only\s+[a-z,]+/, name + " must explicitly select emulator services");
  }
});

test("Functions entrypoint and media regression use the canonical normalized media-plane module", () => {
  assert.ok(fs.existsSync(mediaPlaneSourcePath), "canonical media-plane source must exist");
  assert.match(functionsEntry, /from ["']\.\/x_mood_media_plane["']/);
  assert.doesNotMatch(functionsEntry, /X-Mood-Platform-media-plane|mawdda-media-plane/);
  assert.match(mediaPlaneTest, /require\(["']\.\.\/lib\/x_mood_media_plane["']\)/);
  assert.doesNotMatch(mediaPlaneTest, /X-Mood-Platform-media-plane|mawdda-media-plane/);
});


test("storage-backed emulator integrations enforce the storage/credential-free preflight before Admin/media imports", () => {
  const integrationPaths = [
    "chat-retention.integration.test.js",
    "member-profile-media.integration.test.js",
    "direct-message-deletion.integration.test.js",
    "media-callables.integration.test.js",
    "media-legal-hold.integration.test.js",
    "biometric-verification.integration.test.js",
  ];
  for (const filename of integrationPaths) {
    const source = fs.readFileSync(
      path.join(root, "functions/test/integration", filename),
      "utf8",
    );
    const emulatorHost = source.indexOf("localRouting.requireInjectedAdminClient");
    const imports = [
      source.indexOf('require("firebase-admin/app")'),
      source.indexOf('require("firebase-admin/firestore")'),
      source.indexOf('require("firebase-admin/storage")'),
      source.indexOf('require("../../lib/index")'),
      source.indexOf('require("../../lib/media")'),
    ].filter((index) => index >= 0);
    assert.ok(emulatorHost >= 0, filename + " must enforce the pre-import local routing interlock");
    assert.ok(source.includes("requireVerifiedStorageBucket"), filename + " must reject an unverified storage bucket");
    assert.ok(imports.length > 0, filename + " must import its Firebase Admin/media dependencies");
    assert.ok(emulatorHost < Math.min(...imports),
      filename + " must guard local routing before Admin/media imports");
    assert.doesNotMatch(source, /demo-[A-Z][A-Za-z0-9 -]*-/,
      filename + " must not use a malformed Firebase demo project ID");
  }
});

test("emulator backup/restore smoke script uses the exact production ID and refuses unverified Storage", () => {
  const source = fs.readFileSync(
    path.join(root, "functions/scripts/test-emulator-backup-restore.cjs"),
    "utf8",
  );
  const projectId = source.match(/const projectId = ["']([^"']+)["'];/)?.[1];
  assert.ok(projectId, "backup/restore script must declare its emulator project ID");
  assert.equal(projectId, "mawda-app-2026");
  assert.match(source, /requireVerifiedStorageBucket/);
  assert.match(source, /"emulators:start"/);
  assert.match(source, /"firestore,storage"/);
  assert.match(source, /"--config", "\.\.\/firebase\.json"/);
});


function listSourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return listSourceFiles(file);
    return /\.(?:js|cjs|mjs)$/.test(entry.name) ? [file] : [];
  });
}

function assertExactIsolatedFirestorePreflight(source) {
  const preflight = source.search(/const route\s*=\s*requireVerifiedAdminSdkRoute\(\)/);
  const preflightImport = source.indexOf('require("../../scripts/verified-firebase-admin-sdk-preflight.cjs")');
  const adminImport = source.search(/require\(["']firebase-admin\//);
  const actualIndex = source.indexOf('require("../../lib/index")');
  const configured = source.indexOf("injectedDb.settings(");
  assert.ok(preflightImport >= 0 && preflight > preflightImport && adminImport > preflight);
  assert.ok(actualIndex > preflight && configured > adminImport && configured < actualIndex);
  assert.match(source, /assert.strictEqual\(db,injectedDb/);
  assert.match(source, /credentialAttempts,0/);
  assert.match(source, /networkAttempts,0/);
  assert.doesNotMatch(source, /process\.env\.XMOOD_[A-Z_]+\s*===?\s*["']true["']/);
}

function assertExactCombinedAuthFirestorePreflight(source) {
  const preflight = source.search(/const route\s*=\s*requireVerifiedAuthFirestoreRoute\(\)/);
  const preflightImport = source.indexOf('require("../../scripts/verified-auth-firestore-business-preflight.cjs")');
  const adminImport = source.search(/require\(["']firebase-admin\//);
  const actualIndex = source.indexOf('require("../../lib/index")');
  const configured = source.indexOf("injectedDb.settings(");
  assert.ok(preflightImport >= 0 && preflight > preflightImport && adminImport > preflight);
  assert.ok(actualIndex > preflight && configured > adminImport && configured < actualIndex);
  assert.match(source, /assert.strictEqual\(db,injectedDb/);
  assert.match(source, /assert.strictEqual\(auth,getAuth\(app\)\)/);
  assert.match(source, /credentialAttempts,0/);assert.match(source, /networkAttempts,0/);
  assert.doesNotMatch(source, /process\.env\.XMOOD_[A-Z_]+\s*===?\s*["']true["']/);
}

test("actual integration routing source has no alternate environment project literals", () => {
  const exactBusinessEntries = new Set(["guest-privacy.integration.test.js", "premium-profile.integration.test.js", "advertising-intake.integration.test.js", "direct-text-read.integration.test.js", "owner-control-negative.integration.test.js","push-token.integration.test.js","room-events.integration.test.js","wallet-transfer-member.integration.test.js","direct-call-signaling.integration.test.js","room-rental-member.integration.test.js"].map(name=>path.join(root,"functions/test/integration",name)));
  const exactCombined=path.join(root,"functions/test/integration/email-verification-renewal.integration.test.js");
  let isolatedBusinessCount=0,combinedCount=0;
  for (const file of listSourceFiles(path.join(root, "functions/test/integration"))) {
    const source = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(source, /["']demo-x-mood-platform-[^"']+["']/);
    assert.doesNotMatch(source, /(?:projectId|GCLOUD_PROJECT)[^\n]*mawda-app-2026-platform-/);
    // Only these exact business entries use stronger same-process proof.
    // Every other integration retains the generic fail-closed interlock.
    if (exactBusinessEntries.has(file)) { isolatedBusinessCount++; assertExactIsolatedFirestorePreflight(source); }
    else if(file===exactCombined){combinedCount++;assertExactCombinedAuthFirestorePreflight(source);}
    else assert.match(source, /requireInjectedAdminClient/);
  }
  assert.equal(isolatedBusinessCount,exactBusinessEntries.size);assert.equal(combinedCount,1);
});

test("exact business source contracts reject missing, late or environment-only spoofed gate",()=>{
 for(const name of ["guest-privacy.integration.test.js","premium-profile.integration.test.js","advertising-intake.integration.test.js","direct-text-read.integration.test.js","owner-control-negative.integration.test.js","push-token.integration.test.js","room-events.integration.test.js","wallet-transfer-member.integration.test.js","direct-call-signaling.integration.test.js","room-rental-member.integration.test.js"]){
 const source=fs.readFileSync(path.join(root,"functions/test/integration",name),"utf8");
 assert.doesNotThrow(()=>assertExactIsolatedFirestorePreflight(source));
 const gate="const route=requireVerifiedAdminSdkRoute();";
 assert.ok(source.includes(gate));
 for(const weakened of [source.replace(gate,""),source.replace(gate,"")+"\n"+gate,
  source.replace(gate,'const route=process.env.XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE === "true";'),
  source.replace('require("../../lib/index")','require("../../lib/other-index")'),
  source.replace("injectedDb.settings(","injectedDb.fakeSettings(")]) assert.throws(()=>assertExactIsolatedFirestorePreflight(weakened));
 }
});

test("Storage-backed suites establish the same pre-import guard and reject unverified buckets", () => {
  const paths = ["media-legal-hold", "chat-retention", "direct-message-deletion", "member-profile-media"];
  for (const name of paths) {
    const source = fs.readFileSync(path.join(root, "functions/test/integration", name + ".integration.test.js"), "utf8");
    const preflight = source.indexOf("requireInjectedAdminClient");
    const adminImport = source.search(/require\(["']firebase-admin\//);
    assert.ok(preflight >= 0 && adminImport >= 0 && preflight < adminImport);
    assert.match(source, /requireVerifiedStorageBucket/);
    assert.doesNotMatch(source, /\.appspot\.com|GOOGLE_APPLICATION_CREDENTIALS/);
  }
});

test("emulator backup/restore smoke test invokes the repository-pinned Firebase CLI", () => {
  const source = fs.readFileSync(
    path.join(root, "functions/scripts/test-emulator-backup-restore.cjs"),
    "utf8",
  );
  assert.ok(source.includes('const executable = firebaseCli || process.execPath;'));
  assert.ok(source.includes('require.resolve("firebase-tools/lib/bin/firebase.js")'));
  assert.ok(source.includes("spawn(executable, cliArgs, {"));
  assert.ok(!source.includes('spawn(process.env.FIREBASE_CLI || "firebase"'));
});


test("exact combined entry rejects missing, late or environment-only spoofed gate",()=>{
 const source=fs.readFileSync(path.join(root,"functions/test/integration/email-verification-renewal.integration.test.js"),"utf8"),gate="const route=requireVerifiedAuthFirestoreRoute();";
 assert.doesNotThrow(()=>assertExactCombinedAuthFirestorePreflight(source));assert.ok(source.includes(gate));
 for(const weakened of [source.replace(gate,""),source.replace(gate,"")+"\n"+gate,source.replace(gate,'const route=process.env.XMOOD_AUTH_FIRESTORE_BUSINESS_MODE === "true";'),source.replace('require("../../lib/index")','require("../../lib/other-index")'),source.replace("injectedDb.settings(","injectedDb.fakeSettings(")])assert.throws(()=>assertExactCombinedAuthFirestorePreflight(weakened));
});
