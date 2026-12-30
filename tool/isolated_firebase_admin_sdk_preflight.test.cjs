"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const root=path.resolve(__dirname,"..");
const {planAdminSdkRoute,validateDaemonEnvironment}=require("../functions/scripts/verified-firebase-admin-sdk-preflight.cjs");
const good=()=>({GCLOUD_PROJECT:"mawda-app-2026",FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080",FIRESTORE_ENABLE_TRACING:"off"});
test("only exact registered project and Firestore loopback are accepted in planning",()=>{
 assert.equal(planAdminSdkRoute(good()).projectId,"mawda-app-2026");
 for(const env of [{},{...good(),FIRESTORE_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_STORAGE_EMULATOR_HOST:"127.0.0.1:9199"},{...good(),GOOGLE_APPLICATION_CREDENTIALS:"present"},{...good(),FIREBASE_CONFIG:"{}"},{...good(),FIREBASE_DATABASE_EMULATOR_HOST:"127.0.0.1:9000"}])assert.throws(()=>planAdminSdkRoute(env));
});
test("actual host cannot enter Admin server probe and never imports SDK on refusal",()=>{
 const file=path.join(root,"functions/test/rules/firebase-admin-sdk-firestore.test.js");
 const r=spawnSync(process.execPath,[file],{env:good(),encoding:"utf8"});
 assert.notEqual(r.status,0);assert.match(r.stderr,/LAUNCHER_MODE_MISSING/);assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS/);
});
test("spoofed launcher flags on the actual host fail same-process namespace proof",()=>{
 const file=path.join(root,"functions/test/rules/firebase-admin-sdk-firestore.test.js");
 const env={...good(),XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){
  const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];
  env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;
  env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;
 }
 const r=spawnSync(process.execPath,[file],{env,encoding:"utf8"});
 assert.notEqual(r.status,0);assert.match(r.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS/);
});
test("daemon environment and immutable source are constrained; no generic interlock bypass",()=>{
 const minimal="PATH=/usr/sbin:/usr/bin\0HOME=/home/sandbox\0LC_ALL=C\0";
 assert.doesNotThrow(()=>validateDaemonEnvironment(minimal));assert.throws(()=>validateDaemonEnvironment(minimal+"EXTRA=present\0"));
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8");
 assert.match(p,/FIREBASE_ADMIN_SDK_FIRESTORE_SAME_NAMESPACE_PASS_ONLY/);
 assert.match(p,/business_handler_injection=GUEST_PRIVACY_PREMIUM_PROFILE_ADVERTISING_INTAKE_DIRECT_TEXT_READ_OWNER_CONTROL_NEGATIVE_PUSH_TOKEN_ROOM_EVENTS_WALLET_TRANSFER_MEMBER_DIRECT_CALL_SIGNALING_AND_ROOM_RENTAL_MEMBER_ONLY/);
 assert.match(p,/generic_admin_injection=NOT_RUN/);
 assert.match(p,/release_authorized=false/);
 assert.match(p,/--project_id mawda-app-2026 --single_project_mode true/);
 assert.match(p,/--net --mount --pid --ipc --uts --fork/);
 assert.ok(p.indexOf("SAME_NAMESPACE_PRESTART_PROOF_PASS")<p.indexOf("-jar /runtime/firestore.jar"));
});

test("official wrapper is used only after preflight; token sentinels throw, never provide credentials",()=>{
 const p=fs.readFileSync(path.join(root,"functions/test/rules/firebase-admin-sdk-firestore.test.js"),"utf8");
 assert.ok(p.indexOf("requireVerifiedAdminSdkRoute()")<p.indexOf('require("firebase-admin/app")'));
 assert.match(p,/const credential=applicationDefault\(\)/);
 assert.match(p,/initializeApp\(\{projectId:route.projectId,credential\}\)/);
 assert.match(p,/db=getFirestore\(app\)/);
 assert.match(p,/credentialAttempts,0/);
 assert.match(p,/credentialAttempts\+=1;[\s\S]*throw new Error/);
 assert.doesNotMatch(p,/privateKey:|clientEmail:|access_token:|cert\(/);
});

test("explicit standard universe metadata retains exact loopback and is configured before SDK operations",()=>{
 const p=fs.readFileSync(path.join(root,"functions/test/rules/firebase-admin-sdk-firestore.test.js"),"utf8");
 assert.match(p,/db.settings\(\{projectId:route.projectId,databaseId:"\(default\)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"\}\)/);
 assert.ok(p.indexOf("db.settings(")>p.indexOf("db=getFirestore(app)")&&p.indexOf("db.settings(")<p.indexOf("await ref.create("));
 assert.match(p,/attemptedMethods.push\(label\)/);
 assert.match(p,/FORBIDDEN_CREDENTIAL_METHODS/);
 assert.match(p,/credentialAttempts,0/);
 assert.doesNotMatch(p,/getUniverseDomain\s*=|defineProperty\([^,]+,["']getUniverseDomain["']/);
});


test("existing guest-privacy integration refuses host before importing Firebase SDK or index",()=>{
 const file=path.join(root,"functions/test/integration/guest-privacy.integration.test.js");
 const r=spawnSync(process.execPath,[file],{env:good(),encoding:"utf8"});
 assert.notEqual(r.status,0);assert.match(r.stderr,/LAUNCHER_MODE_MISSING/);
 assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS|GUEST_PRIVACY_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO/);
 const source=fs.readFileSync(file,"utf8");
 assert.ok(source.indexOf("requireVerifiedAdminSdkRoute()")<source.indexOf('require("firebase-admin/app")'));
 assert.ok(source.indexOf("injectedDb.settings(")<source.indexOf('require("../../lib/index")'));
 assert.match(source,/assert.strictEqual\(db,injectedDb/);assert.match(source,/assert.equal\(credentialAttempts,0/);
 assert.match(source,/assert.equal\(networkAttempts,0/);assert.doesNotMatch(source,/privateKey:|clientEmail:|access_token:|cert\(/);
});
test("existing guest-privacy integration refuses spoofed exact identifiers and namespace flags",()=>{
 const file=path.join(root,"functions/test/integration/guest-privacy.integration.test.js");
 const env={...good(),XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const r=spawnSync(process.execPath,[file],{env,encoding:"utf8"});assert.notEqual(r.status,0);assert.match(r.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);
});
test("compiled business inputs are commit-derived, read-only and hashed; exact reviewed test entrypoints only",()=>{
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8");
 const pre=fs.readFileSync(path.join(root,"functions/scripts/verified-firebase-admin-sdk-preflight.cjs"),"utf8");
 const workflow=fs.readFileSync(path.join(root,".github/workflows/isolated-firebase-admin-sdk-firestore.yml"),"utf8");
 assert.match(p,/business-compiler-input-not-exact/);assert.match(p,/tsconfig-not-commit-exact/);
 assert.match(p,/node_modules\/typescript\/bin\/tsc --project tsconfig.json/);
 assert.match(p,/mount -o remount,bind,ro,nosuid,nodev,noexec "\$rootfs\/work\/functions\/lib"/);
 assert.match(p,/compiled-business-file-unverified/);assert.match(p,/record_digest "\$file" "work\/\$relative"/);
 const entries=p.match(/^  readonly -a test_entries=\(\n((?:    \/work\/functions\/test\/[A-Za-z0-9._/-]+\n)+)  \)$/m);
 assert.ok(entries);
 assert.deepEqual(entries[1].trim().split(/\s+/),["/work/functions/test/rules/firebase-admin-sdk-firestore.test.js",...["guest-privacy","premium-profile","advertising-intake","direct-text-read","owner-control-negative","push-token","room-events","wallet-transfer-member","direct-call-signaling","room-rental-member"].map(n=>"/work/functions/test/integration/"+n+".integration.test.js")]);
 assert.match(p,/--test --test-concurrency=1 --test-reporter=tap "\$\{test_entries\[@\]\}"/);
 assert.match(p,/readonly expected_entries="\$\{#test_entries\[@\]\}"/);
 assert.match(p,/verify_admin_suite_tap "\$HOME\/results.tap" "\$expected_entries" "\$expected_tests"/);
 assert.match(p,/guest-privacy-injection-proof-missing/);assert.match(p,/premium-profile-injection-proof-missing/);assert.match(p,/advertising-intake-injection-proof-missing/);assert.match(p,/direct-text-read-injection-proof-missing/);assert.match(p,/owner-control-negative-zero-attempts-proof-missing/);assert.match(pre,/DAEMON_LISTENER_NOT_OWNED/);
 assert.match(workflow,/functions\/src\/\*\*/);assert.match(workflow,/persist-credentials: false/);assert.match(workflow,/contents: read/);
});


test("premium-profile entry denies missing or spoofed actual isolation before any SDK import",()=>{
 const file=path.join(root,"functions/test/integration/premium-profile.integration.test.js");
 const plain=spawnSync(process.execPath,[file],{env:good(),encoding:"utf8"});
 assert.notEqual(plain.status,0);assert.match(plain.stderr,/LAUNCHER_MODE_MISSING/);
 const env={...good(),XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const spoof=spawnSync(process.execPath,[file],{env,encoding:"utf8"});assert.notEqual(spoof.status,0);assert.match(spoof.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);
 for(const r of [plain,spoof])assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS|PREMIUM_PROFILE_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO/);
 const source=fs.readFileSync(file,"utf8");
 assert.ok(source.indexOf("requireVerifiedAdminSdkRoute()")<source.indexOf('require("firebase-admin/app")'));
 assert.ok(source.indexOf("injectedDb.settings(")<source.indexOf('require("../../lib/index")'));
 assert.match(source,/assert.strictEqual\(db,injectedDb/);assert.match(source,/credentialAttempts,0/);assert.match(source,/networkAttempts,0/);
});
test("premium-profile exact entry is staged, verified, hashed, mounted readonly/noexec, and workflow-triggered",()=>{
 const relative="functions/test/integration/premium-profile.integration.test.js",absolute="/work/"+relative;
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8");
 const pre=fs.readFileSync(path.join(root,"functions/scripts/verified-firebase-admin-sdk-preflight.cjs"),"utf8");
 const workflow=fs.readFileSync(path.join(root,".github/workflows/isolated-firebase-admin-sdk-firestore.yml"),"utf8");
 assert.ok(p.includes(absolute+":*|"));assert.equal(p.split("\n").filter(l=>l.includes("for target in")&&l.includes(absolute)).length,2);
 assert.equal(p.split("\n").filter(l=>l.includes("for relative in")&&l.includes(relative)).length,4);
 assert.ok(pre.includes('"'+absolute+'"'));assert.ok(workflow.includes('"'+relative+'"'));
});


test("advertising intake entry denies missing or spoofed actual isolation before SDK import",()=>{
 const file=path.join(root,"functions/test/integration/advertising-intake.integration.test.js");
 const plain=spawnSync(process.execPath,[file],{env:good(),encoding:"utf8"});assert.notEqual(plain.status,0);assert.match(plain.stderr,/LAUNCHER_MODE_MISSING/);
 const env={...good(),XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const spoof=spawnSync(process.execPath,[file],{env,encoding:"utf8"});assert.notEqual(spoof.status,0);assert.match(spoof.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);
 for(const r of [plain,spoof])assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS|ADVERTISING_INTAKE_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO/);
});
test("advertising intake exact entry is staged, verified, hashed, readonly/noexec and workflow-triggered",()=>{
 const relative="functions/test/integration/advertising-intake.integration.test.js",absolute="/work/"+relative;
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8"),pre=fs.readFileSync(path.join(root,"functions/scripts/verified-firebase-admin-sdk-preflight.cjs"),"utf8"),workflow=fs.readFileSync(path.join(root,".github/workflows/isolated-firebase-admin-sdk-firestore.yml"),"utf8");
 assert.ok(p.includes(absolute+":*|"));assert.equal(p.split("\n").filter(l=>l.includes("for target in")&&l.includes(absolute)).length,2);
 assert.equal(p.split("\n").filter(l=>l.includes("for relative in")&&l.includes(relative)).length,4);
 assert.ok(pre.includes('"'+absolute+'"'));assert.ok(workflow.includes('"'+relative+'"'));
});


test("direct text read entry rejects missing and spoofed actual isolation before SDK import",()=>{
 const file=path.join(root,"functions/test/integration/direct-text-read.integration.test.js");
 const plain=spawnSync(process.execPath,[file],{env:good(),encoding:"utf8"});assert.notEqual(plain.status,0);assert.match(plain.stderr,/LAUNCHER_MODE_MISSING/);
 const env={...good(),XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const spoof=spawnSync(process.execPath,[file],{env,encoding:"utf8"});assert.notEqual(spoof.status,0);assert.match(spoof.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);
 for(const r of [plain,spoof])assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS|DIRECT_TEXT_READ_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO/);
});
test("direct text read exact entry is staged, verified, hashed, readonly/noexec and workflow-triggered",()=>{
 const relative="functions/test/integration/direct-text-read.integration.test.js",absolute="/work/"+relative;
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8"),pre=fs.readFileSync(path.join(root,"functions/scripts/verified-firebase-admin-sdk-preflight.cjs"),"utf8"),workflow=fs.readFileSync(path.join(root,".github/workflows/isolated-firebase-admin-sdk-firestore.yml"),"utf8");
 assert.ok(p.includes(absolute+":*|"));assert.equal(p.split("\n").filter(l=>l.includes("for target in")&&l.includes(absolute)).length,2);
 assert.equal(p.split("\n").filter(l=>l.includes("for relative in")&&l.includes(relative)).length,4);
 assert.ok(pre.includes('"'+absolute+'"'));assert.ok(workflow.includes('"'+relative+'"'));
});


test("owner-control negative entry denies missing or spoofed actual isolation before SDK import",()=>{
 const file=path.join(root,"functions/test/integration/owner-control-negative.integration.test.js");
 const plain=spawnSync(process.execPath,[file],{env:good(),encoding:"utf8"});assert.notEqual(plain.status,0);assert.match(plain.stderr,/LAUNCHER_MODE_MISSING/);
 const env={...good(),XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const spoof=spawnSync(process.execPath,[file],{env,encoding:"utf8"});assert.notEqual(spoof.status,0);assert.match(spoof.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);
 for(const r of [plain,spoof])assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS|OWNER_CONTROL_NEGATIVE_ZERO_DATA_PROVIDER_ATTEMPTS/);
});
test("owner-control negative exact entry is staged, verified, hashed, readonly/noexec and workflow-triggered",()=>{
 const relative="functions/test/integration/owner-control-negative.integration.test.js",absolute="/work/"+relative;
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8"),pre=fs.readFileSync(path.join(root,"functions/scripts/verified-firebase-admin-sdk-preflight.cjs"),"utf8"),workflow=fs.readFileSync(path.join(root,".github/workflows/isolated-firebase-admin-sdk-firestore.yml"),"utf8");
 assert.ok(p.includes(absolute+":*|"));assert.equal(p.split("\n").filter(l=>l.includes("for target in")&&l.includes(absolute)).length,2);
 assert.equal(p.split("\n").filter(l=>l.includes("for relative in")&&l.includes(relative)).length,4);
 assert.ok(pre.includes('"'+absolute+'"'));assert.ok(workflow.includes('"'+relative+'"'));
});

test("push token actual entry denies missing or spoofed actual isolation before SDK import",()=>{
 const file=path.join(root,"functions/test/integration/push-token.integration.test.js");
 const plain=spawnSync(process.execPath,[file],{env:good(),encoding:"utf8"});assert.notEqual(plain.status,0);assert.match(plain.stderr,/LAUNCHER_MODE_MISSING/);
 const env={...good(),XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const spoof=spawnSync(process.execPath,[file],{env,encoding:"utf8"});assert.notEqual(spoof.status,0);assert.match(spoof.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);
 for(const r of [plain,spoof])assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS|PUSH_TOKEN_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO/);
});
test("push-token exact entry staged, verified, readonly/noexec, hashed and workflow-triggered",()=>{
 const relative="functions/test/integration/push-token.integration.test.js",absolute="/work/"+relative;
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8"),pre=fs.readFileSync(path.join(root,"functions/scripts/verified-firebase-admin-sdk-preflight.cjs"),"utf8"),workflow=fs.readFileSync(path.join(root,".github/workflows/isolated-firebase-admin-sdk-firestore.yml"),"utf8");
 assert.ok(p.includes(absolute+":*|"));assert.equal(p.split("\n").filter(l=>l.includes("for target in")&&l.includes(absolute)).length,2);
 assert.equal(p.split("\n").filter(l=>l.includes("for relative in")&&l.includes(relative)).length,4);
 assert.ok(pre.includes('"'+absolute+'"'));assert.ok(workflow.includes('"'+relative+'"'));
 assert.match(p,/push-token-injection-proof-missing/);
 const entry=fs.readFileSync(path.join(root,relative),"utf8");
 assert.match(entry,/FORBIDDEN_REAL_FCM_OPERATION/);
 const source=fs.readFileSync(path.join(root,"functions/src/index.ts"),"utf8");
 const registration=source.slice(source.indexOf("export const registerPushToken"),source.indexOf("export const unregisterPushToken"));
 const deactivation=source.slice(source.indexOf("export const unregisterPushToken"),source.indexOf("export const getMyBlockedUsers"));
 assert.match(registration,/requirePushTokenMemberSession/);assert.match(registration,/db.runTransaction/);
 assert.ok(registration.indexOf("transaction.get(userRef)")<registration.indexOf("transaction.set(tokenRef"));
 assert.match(deactivation,/requirePushTokenMemberSession/);assert.match(deactivation,/transaction.get\(tokenRef\)/);
 assert.match(deactivation,/transaction.update\(tokenRef/);assert.doesNotMatch(deactivation,/transaction.set\(/);
});

test("room event entry refuses host or spoofed isolation before SDK import",()=>{
 const file=path.join(root,"functions/test/integration/room-events.integration.test.js");
 const plain=spawnSync(process.execPath,[file],{env:good(),encoding:"utf8"});assert.notEqual(plain.status,0);assert.match(plain.stderr,/LAUNCHER_MODE_MISSING/);
 const env={...good(),XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const spoof=spawnSync(process.execPath,[file],{env,encoding:"utf8"});assert.notEqual(spoof.status,0);assert.match(spoof.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);
 for(const r of [plain,spoof])assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS|ROOM_EVENTS_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO/);
});
test("room-event exact entry staged, verified, readonly/noexec, hashed and workflow-triggered",()=>{
 const relative="functions/test/integration/room-events.integration.test.js",absolute="/work/"+relative;
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8"),pre=fs.readFileSync(path.join(root,"functions/scripts/verified-firebase-admin-sdk-preflight.cjs"),"utf8"),workflow=fs.readFileSync(path.join(root,".github/workflows/isolated-firebase-admin-sdk-firestore.yml"),"utf8");
 assert.ok(p.includes(absolute+":*|"));assert.equal(p.split("\n").filter(l=>l.includes("for target in")&&l.includes(absolute)).length,2);
 assert.equal(p.split("\n").filter(l=>l.includes("for relative in")&&l.includes(relative)).length,4);
 assert.ok(pre.includes('"'+absolute+'"'));assert.ok(workflow.includes('"'+relative+'"'));
 assert.match(p,/room-events-injection-proof-missing/);
 const src=fs.readFileSync(path.join(root,"functions/src/index.ts"),"utf8");
 for(const [name,next] of [["createRoomEvent","listRoomEvents"],["listRoomEvents","rsvpRoomEvent"],["rsvpRoomEvent","cancelRoomEventRsvp"],["cancelRoomEventRsvp","setRoomEventStatus"],["setRoomEventStatus","sendRoomMessage"]]){
  const body=src.slice(src.indexOf("export const "+name),src.indexOf("export const "+next));
  assert.match(body,/requireRoomEventMemberSession/);assert.match(body,/requireRoomEventAccess\(transaction/);
 }
 assert.match(src,/isActiveRentedPrivateRoom\(room, data, Date.now\(\)\)/);
 assert.match(src,/readOnly: true/);
});


test("actual launcher TAP verifier derives exact entry proofs and rejects missing, duplicate, substring or conflicting summaries",()=>{
 const runner=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8");
 const fn=runner.match(/# BEGIN_ADMIN_TAP_VERIFIER\n([\s\S]*?)# END_ADMIN_TAP_VERIFIER/)[1];
 const entries=runner.match(/^  readonly -a test_entries=\(\n((?:    \/work\/functions\/test\/[A-Za-z0-9._/-]+\n)+)  \)$/m)[1].trim().split(/\s+/);
 const expectedTests=entries.reduce((n,f)=>n+fs.readFileSync(path.join(root,f.slice(6)),"utf8").split("\n").filter(l=>l.startsWith('test("')).length,0);
 const markers=[...fn.matchAll(/^    ([A-Z_]+_CREDENTIAL_ATTEMPTS_ZERO):[a-z-]+$/gm)].map(m=>"# "+m[1]);
 assert.equal(markers.length,entries.length);
 const pre="# SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS";
 const goodTap=[...Array(entries.length).fill(pre),...markers,"# OWNER_CONTROL_NEGATIVE_ZERO_DATA_PROVIDER_ATTEMPTS","# tests "+expectedTests,"# pass "+expectedTests,"# fail 0","# skipped 0","# cancelled 0","# todo 0"].join("\n")+"\n";
 const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"xmood-admin-tap-test-"));
 try{
  const file=path.join(dir,"tap");
  const check=(raw,entriesArg=entries.length,testsArg=expectedTests)=>{fs.writeFileSync(file,raw);return spawnSync("/usr/bin/bash",["-c",'set -Eeuo pipefail; fail(){ printf "%s\\n" "$1" >&2; exit 78; }\n'+fn+'\nreadonly expected_entries="$2" expected_tests="$3" tap=caller marker=caller reason=caller actual=caller; readonly -a entry_markers=(caller); verify_admin_suite_tap "$1" "$expected_entries" "$expected_tests"; [[ "$tap" == caller && "$marker" == caller && "$reason" == caller && "$actual" == caller && "${entry_markers[0]}" == caller ]]',"verify",file,String(entriesArg),String(testsArg)],{encoding:"utf8"});};
  assert.equal(check(goodTap).status,0);
  for(const [text,reason] of [[goodTap.replace(pre,"missing"),"child-proof-marker-missing"],[goodTap+pre+"\n","child-proof-marker-missing"],[goodTap.replace(pre,pre+" counterfeit"),"child-proof-marker-missing"],[goodTap.replace(markers[1],"missing"),"guest-privacy-injection-proof-missing"],[goodTap+markers[1]+"\n","guest-privacy-injection-proof-missing"],[goodTap+"# fail 1\n","duplicate-or-conflicting-admin-sdk-terminal-summary"],[goodTap+"# pass "+expectedTests+"\n","required-admin-sdk-probe-results-incomplete"]]){
   const result=check(text);assert.equal(result.status,78,reason);assert.match(result.stderr,new RegExp(reason));
  }
  assert.equal(check(goodTap,6).status,78);
  assert.equal(check(goodTap,entries.length,expectedTests-1).status,78);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test("wallet member lane covers exactly three legacy transfer cases, never the eleven owner-dependent cases",()=>{
 const relative="functions/test/integration/wallet-transfer-member.integration.test.js",absolute="/work/"+relative;
 const source=fs.readFileSync(path.join(root,relative),"utf8"),legacy=fs.readFileSync(path.join(root,"functions/test/integration/wallet-store.integration.test.js"),"utf8");
 const start='test("coin transfer atomically',end='test("store purchase atomically';
 assert.equal(source.slice(source.indexOf(start)).trimEnd(),legacy.slice(legacy.indexOf(start),legacy.indexOf(end)).trimEnd());
 assert.equal((source.match(/^test\("/gm)||[]).length,3);assert.equal((legacy.match(/^test\("/gm)||[]).length,14);
 assert.match(source,/eleven owner-dependent cases remain BLOCKED/);assert.doesNotMatch(source,/ownerRequest|platformOwner|sign_in_second_factor|requireInjectedAdminClient/);
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8"),pre=fs.readFileSync(path.join(root,"functions/scripts/verified-firebase-admin-sdk-preflight.cjs"),"utf8"),workflow=fs.readFileSync(path.join(root,".github/workflows/isolated-firebase-admin-sdk-firestore.yml"),"utf8");
 assert.ok(p.includes(absolute+":*|"));assert.equal(p.split("\n").filter(l=>l.includes("for target in")&&l.includes(absolute)).length,2);
 assert.equal(p.split("\n").filter(l=>l.includes("for relative in")&&l.includes(relative)).length,4);
 assert.ok(pre.includes('"'+absolute+'"'));assert.ok(workflow.includes('"'+relative+'"'));
 assert.match(p,/wallet-transfer-member-injection-proof-missing/);
 const plain=spawnSync(process.execPath,[path.join(root,relative)],{env:good(),encoding:"utf8"});assert.notEqual(plain.status,0);assert.match(plain.stderr,/LAUNCHER_MODE_MISSING/);
 const env={...good(),XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const spoof=spawnSync(process.execPath,[path.join(root,relative)],{env,encoding:"utf8"});assert.notEqual(spoof.status,0);assert.match(spoof.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);
 for(const r of [plain,spoof])assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS|WALLET_TRANSFER_MEMBER_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO/);
});

test("direct-call lane contains exactly four unchanged legacy direct cases plus a group-plane denial, not six blocked group/mixed cases",()=>{
 const relative="functions/test/integration/direct-call-signaling.integration.test.js",absolute="/work/"+relative;
 const source=fs.readFileSync(path.join(root,relative),"utf8"),legacy=fs.readFileSync(path.join(root,"functions/test/integration/call-signaling.integration.test.js"),"utf8");
 const selected=['test("direct call lifecycle','test("expired ringing calls','test("server enforces rolling','test("server starts a non-resettable'];
 const testBodies=text=>[...text.matchAll(/^test\("/gm)].map((hit,i,all)=>text.slice(hit.index,all[i+1]?.index??text.length).trimEnd());
 const legacyCases=testBodies(legacy),candidateCases=testBodies(source);
 assert.equal(legacyCases.length,10);assert.equal(candidateCases.length,5);
 for(let i=0;i<selected.length;i++)assert.equal(candidateCases[i],legacyCases.find(body=>body.startsWith(selected[i])));
 assert.match(candidateCases[4],/GROUP|group media plane remains unavailable/);assert.match(candidateCases[4],/SFU/);assert.match(candidateCases[4],/\[session,groupLock,quota\]/);
 assert.match(source,/six group\/mixed provider-dependent cases remain BLOCKED/);assert.doesNotMatch(source,/GROUP_CALL_MEDIA_PLANE_EMULATOR_ENABLED|platformOwner|sign_in_second_factor|requireInjectedAdminClient/);
 assert.ok(source.indexOf('CALL_USAGE_POLICY_REF.delete()')<source.indexOf('injectedDb.terminate()'));
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8"),pre=fs.readFileSync(path.join(root,"functions/scripts/verified-firebase-admin-sdk-preflight.cjs"),"utf8"),workflow=fs.readFileSync(path.join(root,".github/workflows/isolated-firebase-admin-sdk-firestore.yml"),"utf8");
 assert.ok(p.includes(absolute+":*|"));assert.equal(p.split("\n").filter(l=>l.includes("for target in")&&l.includes(absolute)).length,2);
 assert.equal(p.split("\n").filter(l=>l.includes("for relative in")&&l.includes(relative)).length,4);
 assert.ok(pre.includes('"'+absolute+'"'));assert.ok(workflow.includes('"'+relative+'"'));
 assert.match(p,/direct-call-signaling-injection-proof-missing/);
 const plain=spawnSync(process.execPath,[path.join(root,relative)],{env:good(),encoding:"utf8"});assert.notEqual(plain.status,0);assert.match(plain.stderr,/LAUNCHER_MODE_MISSING/);
 const env={...good(),XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const spoof=spawnSync(process.execPath,[path.join(root,relative)],{env,encoding:"utf8"});assert.notEqual(spoof.status,0);assert.match(spoof.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);
 for(const r of [plain,spoof])assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS|DIRECT_CALL_SIGNALING_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO/);
});

test("rental member lane preserves quote-bound member lifecycle assertions and supported conflicting capacity, never owner-plan authority",()=>{
 const relative="functions/test/integration/room-rental-member.integration.test.js",absolute="/work/"+relative;
 const source=fs.readFileSync(path.join(root,relative),"utf8"),legacy=fs.readFileSync(path.join(root,"functions/test/integration/room-rental.integration.test.js"),"utf8");
 const start='test("member room rental',end='test("scheduled rental expiry';
 const legacyMember=legacy.slice(legacy.indexOf(start),legacy.indexOf(end)).trimEnd();
 const candidateMember=source.slice(source.indexOf(start),source.indexOf("// BEGIN_EXACT_RENTAL_LIFECYCLE_TESTS")).trimEnd();assert.equal(candidateMember,legacyMember);
 assert.equal((source.match(/^test\("/gm)||[]).length,5);assert.equal((legacy.match(/^test\("/gm)||[]).length,3);
 assert.match(source,/owner-plan publication case remains BLOCKED/);assert.doesNotMatch(source,/ownerRequest|platformOwner|sign_in_second_factor|setRoomRentalPlans|requireInjectedAdminClient/);
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8"),pre=fs.readFileSync(path.join(root,"functions/scripts/verified-firebase-admin-sdk-preflight.cjs"),"utf8"),workflow=fs.readFileSync(path.join(root,".github/workflows/isolated-firebase-admin-sdk-firestore.yml"),"utf8");
 assert.ok(p.includes(absolute+":*|"));assert.equal(p.split("\n").filter(l=>l.includes("for target in")&&l.includes(absolute)).length,2);
 assert.equal(p.split("\n").filter(l=>l.includes("for relative in")&&l.includes(relative)).length,4);
 assert.ok(pre.includes('"'+absolute+'"'));assert.ok(workflow.includes('"'+relative+'"'));
 assert.match(p,/room-rental-member-injection-proof-missing/);
 const plain=spawnSync(process.execPath,[path.join(root,relative)],{env:good(),encoding:"utf8"});assert.notEqual(plain.status,0);assert.match(plain.stderr,/LAUNCHER_MODE_MISSING/);
 const env={...good(),XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const spoof=spawnSync(process.execPath,[path.join(root,relative)],{env,encoding:"utf8"});assert.notEqual(spoof.status,0);assert.match(spoof.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);
 for(const r of [plain,spoof])assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS|ROOM_RENTAL_MEMBER_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO/);
});
