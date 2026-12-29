"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { PROJECT_ID, validateRouting, requireVerifiedStorageBucket, requireInjectedAdminClient, blockProtectedLiveProbe } = require("../scripts/local-emulator-routing.cjs");
function valid() { return { GCLOUD_PROJECT: PROJECT_ID, FIREBASE_CONFIG: JSON.stringify({projectId: PROJECT_ID}), FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080" }; }
test("pure routing validation requires exact identity and numeric loopback", () => {
  const env = valid(), before = JSON.stringify(env);
  assert.deepEqual(validateRouting(env, ["firestore"]), {projectId: PROJECT_ID, endpoints:{firestore:{host:"127.0.0.1",port:8080}}});
  assert.equal(JSON.stringify(env), before);
});
test("reject missing project, malformed identity, different platform field, and missing local host", () => {
  assert.throws(() => validateRouting({}, ["firestore"]), /PRODUCTION_PROJECT_ID_MISSING/);
  assert.throws(() => validateRouting({...valid(), GCLOUD_PROJECT:""}), /PROJECT_MISMATCH/);
  assert.throws(() => validateRouting({...valid(), GOOGLE_CLOUD_PROJECT:" "}), /PROJECT_MISMATCH/);
  assert.throws(() => validateRouting({...valid(), FIREBASE_CONFIG:"{"}), /FIREBASE_CONFIG_INVALID/);
  const env = valid(); delete env.FIRESTORE_EMULATOR_HOST;
  assert.throws(() => validateRouting(env, ["firestore"]), /FIRESTORE_HOST_MISSING/);
});
test("reject remote, wildcard, DNS, HTTPS, invalid port, and optional remote hosts", () => {
  for (const host of ["192.0.2.1:8080", "0.0.0.0:8080", "localhost:8080", "https://127.0.0.1:8080", "127.0.0.1:0", "127.0.0.1:65536", "127.0.0.1:8080/path"]) {
    assert.throws(() => validateRouting({...valid(), FIRESTORE_EMULATOR_HOST:host}), /NOT_LOOPBACK/);
  }
  assert.throws(() => validateRouting({...valid(), FIREBASE_AUTH_EMULATOR_HOST:"192.0.2.1:9099"}), /NOT_LOOPBACK/);
});
test("refuse credentials, unverified storage configuration, and protected probes", () => {
  for (const name of ["GOOGLE_APPLICATION_CREDENTIALS","FIREBASE_TOKEN","CLOUDSDK_AUTH_ACCESS_TOKEN","HTTPS_PROXY"]) {
    assert.throws(() => validateRouting({...valid(), [name]:"<present>"}), /FORBIDDEN/);
  }
  assert.throws(() => validateRouting({...valid(),FIREBASE_CONFIG:JSON.stringify({projectId:PROJECT_ID,databaseURL:"<not-an-approved-field>"})}), /UNVERIFIED_FIELD/);
  assert.throws(() => requireVerifiedStorageBucket(), /PRODUCTION_STORAGE_BUCKET_UNVERIFIED/);
  assert.throws(() => requireInjectedAdminClient(["storage"]), /PRODUCTION_STORAGE_BUCKET_UNVERIFIED/);
  assert.throws(() => blockProtectedLiveProbe(), /PROTECTED_LIVE_PROBE/);
});

test("exact production ID and loopback cannot authorize direct SDK or Admin execution in Stage A", () => {
  const { spawnSync } = require("node:child_process");
  const modulePath = require.resolve("../scripts/local-emulator-routing.cjs");
  for (const [call, reason] of [
    ["requireLocalRouting", "SAME_PROCESS_OFFLINE_ISOLATION_LAUNCHER_NOT_VERIFIED"],
    ["requireInjectedAdminClient", "ADMIN_EMULATOR_CLIENT_INJECTION_NOT_IMPLEMENTED"],
  ]) {
    const result = spawnSync(process.execPath, ["-e", "require(" + JSON.stringify(modulePath) + ")[" + JSON.stringify(call) + "](['firestore'])"], { env: valid(), encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes("LOCAL_EMULATOR_BLOCKED:" + reason));
  }
});
