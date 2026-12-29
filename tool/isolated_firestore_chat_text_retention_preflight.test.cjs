"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const root=path.resolve(__dirname,"..");
const {planChatTextRetentionRoute,validateDaemonEnvironment}=require("../functions/scripts/verified-firestore-chat-text-retention-preflight.cjs");
const good=()=>({GCLOUD_PROJECT:"mawda-app-2026",FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080",FIRESTORE_ENABLE_TRACING:"off"});
const testFile=path.join(root,"functions/test/rules/firestore-chat-text-retention.test.js");
test("chat text retention route requires the exact project, loopback and no cloud credentials or other emulators",()=>{
 assert.equal(planChatTextRetentionRoute(good()).projectId,"mawda-app-2026");
 for(const env of [{},{...good(),GCLOUD_PROJECT:"wrong-project"},{...good(),FIRESTORE_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_STORAGE_EMULATOR_HOST:"127.0.0.1:9199"},{...good(),GOOGLE_APPLICATION_CREDENTIALS:"present"},{...good(),FIREBASE_CONFIG:"{}"},{...good(),FIREBASE_DATABASE_EMULATOR_HOST:"127.0.0.1:9000"},{...good(),FIRESTORE_ENABLE_TRACING:"on"}])assert.throws(()=>planChatTextRetentionRoute(env));
});
test("ordinary host cannot enter the chat text retention runtime or import the SDK",()=>{
 const r=spawnSync(process.execPath,[testFile],{env:good(),encoding:"utf8"});
 assert.notEqual(r.status,0);assert.match(r.stderr,/LAUNCHER_MODE_MISSING/);assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIRESTORE_CHAT_TEXT_RETENTION_PREFLIGHT_PASS/);
});
test("spoofed flags cannot pass actual kernel namespace proof",()=>{
 const env={...good(),XMOOD_FIRESTORE_CHAT_TEXT_RETENTION_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const r=spawnSync(process.execPath,[testFile],{env,encoding:"utf8"});
 assert.notEqual(r.status,0);assert.match(r.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIRESTORE_CHAT_TEXT_RETENTION_PREFLIGHT_PASS/);
});
test("daemon has the minimal environment and the same exact namespace and listener owner",()=>{
 const minimal="PATH=/usr/sbin:/usr/bin\0HOME=/home/sandbox\0LC_ALL=C\0";
 assert.doesNotThrow(()=>validateDaemonEnvironment(minimal));assert.throws(()=>validateDaemonEnvironment(minimal+"EXTRA=present\0"));assert.throws(()=>validateDaemonEnvironment(minimal+"HOME=/home/sandbox\0"));
 const p=fs.readFileSync(path.join(root,"functions/scripts/verified-firestore-chat-text-retention-preflight.cjs"),"utf8");
 for(const marker of ["DAEMON_COMMAND_MISMATCH","DAEMON_LISTENER_NOT_OWNED","DAEMON_OR_PROCESS_UID_MISMATCH","CREDENTIAL_PATH_NOT_ISOLATED","NONLOCAL_IPV4_ROUTE","NONLOCAL_IPV6_ROUTE","READONLY_INPUT_NOT_PROVEN"])assert.match(p,new RegExp(marker));
});
test("runner stages reviewed source and compiled derivatives only; no physical media sweep",()=>{
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firestore-chat-text-retention.sh"),"utf8");
 for(const f of ["chat-text-retention-sweep","chat-retention-policy"]){
  const absolute="/work/functions/src/"+f+".ts",relative="functions/src/"+f+".ts",compiled="/work/functions/lib/"+f+".js";
  assert.ok(p.includes(absolute+":*|"));assert.ok(p.includes(compiled+":*|"));assert.ok(p.split("\n").filter(l=>l.includes("for target in")&&l.includes(absolute)).length===2);
  assert.ok(p.split("\n").filter(l=>l.includes("for relative in")&&l.includes(relative)).length===4);
 }
 assert.match(p,/FIRESTORE_CHAT_TEXT_RETENTION_SAME_NAMESPACE_PASS_ONLY/);assert.match(p,/physical_media_deletion=NOT_RUN/);assert.match(p,/temporary_full_conversation_sweep=NOT_RUN/);
 assert.match(p,/release_authorized=false/);assert.match(p,/--project_id mawda-app-2026 --single_project_mode true/);assert.match(p,/--net --mount --pid --ipc --uts --fork/);
 assert.ok(p.indexOf("SAME_NAMESPACE_PRESTART_PROOF_PASS")<p.indexOf("-jar /runtime/firestore.jar"));assert.match(p,/FIRESTORE_CHAT_TEXT_RETENTION_CREDENTIAL_ATTEMPTS_ZERO/);
});
test("workflow has exact checkout and read-only GitHub permissions, no deployment",()=>{
 const w=fs.readFileSync(path.join(root,".github/workflows/isolated-firestore-chat-text-retention.yml"),"utf8");
 assert.match(w,/permissions:\n  contents: read/);assert.match(w,/persist-credentials: false/);assert.match(w,/ref: \$\{\{ github.sha \}\}/);
 assert.doesNotMatch(w,/id-token: write|secrets\.|firebase deploy|gcloud auth|billing/);
});
test("production wrapper invokes the exact injected module; no Storage or default SDK discovery in tested business module",()=>{
 const q=fs.readFileSync(path.join(root,"functions/src/chat-text-retention-sweep.ts"),"utf8");
 const wrapper=fs.readFileSync(path.join(root,"functions/src/retention.ts"),"utf8");
 assert.match(q,/runChatTextRetentionSweepWithFirestore/);assert.match(q,/db.runTransaction/);
 assert.doesNotMatch(q,/initializeApp\(|getFirestore\(|mediaBucket\(|firebase-admin\/storage|fetch\(/);
 assert.match(wrapper,/return runChatTextRetentionSweepWithFirestore\(getFirestore\(\), logger\);/);
 const temporary=fs.readFileSync(path.join(root,"functions/src/temporary-chat-retention-sweep.ts"),"utf8");
 assert.match(wrapper,/await runTemporaryChatRetentionSweepWithFirestore\(getFirestore\(\), logger\);/);
 assert.match(temporary,/await backfillLegacyTemporaryChatClocks\(db\)/);
});
