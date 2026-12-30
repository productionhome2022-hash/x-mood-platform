"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const root=path.resolve(__dirname,"..");
const {planPrivateCompositionRoute,validateDaemonEnvironment}=require("../functions/scripts/verified-firestore-private-composition-preflight.cjs");
const good=()=>({GCLOUD_PROJECT:"mawda-app-2026",FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080",FIRESTORE_ENABLE_TRACING:"off"});
const testFile=path.join(root,"functions/test/rules/firestore-private-composition.test.js");
test("composition route requires the exact project, loopback and no cloud credentials or other emulators",()=>{
 assert.equal(planPrivateCompositionRoute(good()).projectId,"mawda-app-2026");
 for(const env of [{},{...good(),GCLOUD_PROJECT:"wrong-project"},{...good(),FIRESTORE_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_STORAGE_EMULATOR_HOST:"127.0.0.1:9199"},{...good(),GOOGLE_APPLICATION_CREDENTIALS:"present"},{...good(),FIREBASE_CONFIG:"{}"},{...good(),FIREBASE_DATABASE_EMULATOR_HOST:"127.0.0.1:9000"},{...good(),FIRESTORE_ENABLE_TRACING:"on"}])assert.throws(()=>planPrivateCompositionRoute(env));
});
test("ordinary host cannot enter the composition runtime or import the SDK",()=>{
 const r=spawnSync(process.execPath,[testFile],{env:good(),encoding:"utf8"});
 assert.notEqual(r.status,0);assert.match(r.stderr,/LAUNCHER_MODE_MISSING/);assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIRESTORE_PRIVATE_COMPOSITION_PREFLIGHT_PASS/);
});
test("spoofed flags cannot pass actual kernel namespace proof",()=>{
 const env={...good(),XMOOD_FIRESTORE_PRIVATE_COMPOSITION_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const r=spawnSync(process.execPath,[testFile],{env,encoding:"utf8"});
 assert.notEqual(r.status,0);assert.match(r.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIRESTORE_PRIVATE_COMPOSITION_PREFLIGHT_PASS/);
});
test("daemon has the minimal environment and the same exact namespace and listener owner",()=>{
 const minimal="PATH=/usr/sbin:/usr/bin\0HOME=/home/sandbox\0LC_ALL=C\0";
 assert.doesNotThrow(()=>validateDaemonEnvironment(minimal));assert.throws(()=>validateDaemonEnvironment(minimal+"EXTRA=present\0"));assert.throws(()=>validateDaemonEnvironment(minimal+"HOME=/home/sandbox\0"));
 const p=fs.readFileSync(path.join(root,"functions/scripts/verified-firestore-private-composition-preflight.cjs"),"utf8");
 for(const marker of ["DAEMON_COMMAND_MISMATCH","DAEMON_LISTENER_NOT_OWNED","DAEMON_OR_PROCESS_UID_MISMATCH","CREDENTIAL_PATH_NOT_ISOLATED","NONLOCAL_IPV4_ROUTE","NONLOCAL_IPV6_ROUTE","READONLY_INPUT_NOT_PROVEN"])assert.match(p,new RegExp(marker));
});
const implementationFiles=["storage/private-storage.mjs","storage/firestore-quota-ledger.mjs","storage/supabase-private-service.mjs","storage/supabase-rest-transport.mjs","storage/supabase-workload-credential.mjs","storage/private-retention-worker.mjs","storage/retention-queue-ledger.mjs","storage/supplemental-queue-bridge.mjs","storage/supabase-canonical-adapter.mjs","src/media-quota.ts"];
// Test an actual staged import in a scratch directory with *only* the
// exact mounted implementation inputs; the real provider modules are pure
// at import and no operation, network, signer, or provider call is invoked.
test("isolated implementation mount graph is dependency-complete before real emulator startup",async()=>{
 const os=require("node:os"),{pathToFileURL}=require("node:url");
 const stage=fs.mkdtempSync(path.join(os.tmpdir(),"xmood-isolated-composition-import-"));
 try {
  for(const name of implementationFiles){const dest=path.join(stage,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,"functions",name),dest);}
  // Import the entire staged implementation graph, not the unrestricted
  // original checkout. Any future relative dependency missing from the
  // allowlist fails this procedural test before daemon setup.
  for(const name of implementationFiles.filter(f=>f.endsWith(".mjs"))) await import(pathToFileURL(path.join(stage,name)).href);
  const quota=fs.readFileSync(path.join(stage,"src/media-quota.ts"),"utf8");
  assert.doesNotMatch(quota,/\b(?:import|require)\s*(?:\(|["'])|\bfrom\s*["']/);
 } finally {fs.rmSync(stage,{recursive:true,force:true});}
});
test("runner binds the exact committed implementation files only and never qualifies provider access",()=>{
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firestore-private-composition.sh"),"utf8");
 const pre=fs.readFileSync(path.join(root,"functions/scripts/verified-firestore-private-composition-preflight.cjs"),"utf8");
 const workflow=fs.readFileSync(path.join(root,".github/workflows/isolated-firestore-private-composition.yml"),"utf8");
 for(const f of implementationFiles){
  const relative="functions/"+f,absolute="/work/"+relative;
  assert.ok(p.includes(absolute+":*|"));assert.ok(p.split("\n").filter(l=>l.includes("for target in")&&l.includes(absolute)).length===2);
  assert.ok(p.split("\n").filter(l=>l.includes("for relative in")&&l.includes(relative)).length===4);
  assert.ok(pre.includes('"'+absolute+'"'));assert.ok(workflow.includes('"'+relative+'"'));
 }
 assert.match(p,/FIRESTORE_PRIVATE_COMPOSITION_SAME_NAMESPACE_PASS_ONLY/);assert.match(p,/provider_access=NOT_RUN/);assert.match(p,/physical_provider_deletion=NOT_RUN/);assert.match(p,/FIRESTORE_PRIVATE_COMPOSITION_PROVIDER_FIXTURE_ONLY/);assert.match(p,/fixture_evidence=LOCAL_SYNTHETIC_ONLY/);
 assert.match(p,/release_authorized=false/);assert.match(p,/--project_id mawda-app-2026 --single_project_mode true/);assert.match(p,/--net --mount --pid --ipc --uts --fork/);
 assert.ok(p.indexOf("SAME_NAMESPACE_PRESTART_PROOF_PASS")<p.indexOf("-jar /runtime/firestore.jar"));
 assert.match(p,/FIRESTORE_PRIVATE_COMPOSITION_CREDENTIAL_ATTEMPTS_ZERO/);
});
test("workflow has exact checkout and read-only GitHub permissions, no deployment",()=>{
 const w=fs.readFileSync(path.join(root,".github/workflows/isolated-firestore-private-composition.yml"),"utf8");
 assert.match(w,/permissions:\n  contents: read/);assert.match(w,/persist-credentials: false/);assert.match(w,/ref: \$\{\{ github.sha \}\}/);
 assert.doesNotMatch(w,/id-token: write|secrets\.|firebase deploy|gcloud auth|billing/);
});
test("the tested ledger has no default Firebase SDK initialization or network route",()=>{
 const q=fs.readFileSync(path.join(root,"functions/storage/firestore-quota-ledger.mjs"),"utf8");
 assert.match(q,/createFirestoreQuotaLedger\(\{firestore,now=Date.now\}\)/);
 assert.match(q,/firestore.runTransaction/);assert.doesNotMatch(q,/initializeApp\(|getFirestore\(|fetch\(|https\.request\(/);
});
