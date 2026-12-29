"use strict";
// Pure source and negative-control tests; never start an emulator or
// invoke a Firebase SDK, project endpoint, real credential or cloud action.
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {spawnSync}=require("node:child_process");
const root=path.resolve(__dirname,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const launcherPath=path.join(root,"scripts/run-isolated-rtdb-rules.sh");
const launcher=read("scripts/run-isolated-rtdb-rules.sh");
const flow=read(".github/workflows/isolated-rtdb-rules.yml");
const actualTest=read("functions/test/rules/rtdb-locked.rules.test.js");

test("exact prestart proof, hash and Java version precede the only emulator launch",()=>{
 assert.equal(spawnSync("/usr/bin/bash",["-n",launcherPath]).status,0);
 const start=launcher.indexOf(" -jar /runtime/rtdb.jar");
 assert.ok(start>launcher.indexOf("SAME_NAMESPACE_PRESTART_PROOF_PASS"));
 assert.ok(start>launcher.indexOf("sha256sum -c --strict /input/runtime-manifest.sha256"));
 assert.ok(start>launcher.indexOf("isolated-Java-major-mismatch"));
 assert.equal((launcher.match(/ -jar \/runtime\/rtdb\.jar/g)||[]).length,1);
 const line=launcher.split("\n").find(x=>x.includes(" -jar /runtime/rtdb.jar"));
 assert.match(line,/^\s*\/usr\/bin\/env -i PATH=\/usr\/sbin:\/usr\/bin HOME=\/home\/sandbox LC_ALL=C /);
 assert.match(line,/--host 127\.0\.0\.1 --port 9000 --single_project_mode Error/);
 assert.doesNotMatch(line,/--project_id|--rules|--functions_emulator|--single_project_mode (?:true|false|Warning)/);
 assert.doesNotMatch(launcher,/firebase\s+emulators:(?:exec|start)/);
});

test("exact production identifiers and local proof, no generic Storage resource",()=>{
 assert.match(launcher,/mawda-app-2026-default-rtdb/);
 assert.match(launcher,/project=mawda-app-2026 namespace=mawda-app-2026-default-rtdb host=127\.0\.0\.1:9000/);
 assert.match(launcher,/FIREBASE_DATABASE_EMULATOR_HOST=127\.0\.0\.1:9000/);
 assert.doesNotMatch(launcher,/gs:\/\/|FIREBASE_STORAGE_EMULATOR_HOST=/);
 assert.match(launcher,/b70d99344caf17c98b6f910fa8f6edf32a7c016cb1035e8915f70d38901eb97f/);
 assert.match(launcher,/34495935/);
 assert.match(launcher,/firebase-database-emulator-v4\.11\.2\.jar/);
 assert.match(launcher,/downloadableEmulatorInfo\.json"\)\)\.database/);
});

test("fresh network mount PID namespace, no credentials, same-process daemon and child proof remain obligatory",()=>{
 for(const expected of ["namespace-not-fresh","privilege-drop-failed","capabilities-not-dropped","new-privileges-not-disabled","unexpected-inherited-descriptor","unexpected-environment-name","mount-not-isolated","mount-not-readonly","runtime-mount-execution-flags","data-input-executable","unexpected-mount","network-interface-not-loopback-only","nonlocal-IPv4-route","nonlocal-IPv6-route","daemon-namespace-differs","non-loopback-listener","child-proof-marker-missing"])
  assert.ok(launcher.includes(expected),expected);
 assert.match(launcher,/--net --mount --pid --ipc --uts --fork --kill-child=SIGKILL/);
 assert.match(launcher,/--clear-groups --bounding-set=-all --inh-caps=-all --ambient-caps=-all --no-new-privs/);
 assert.doesNotMatch(launcher,/\/work\/\/work\//);
 assert.ok(launcher.indexOf("host-namespace-tools-unavailable")<launcher.indexOf("public-locked-dependency-cache-failed"));
});

test("exact Git source and pinned public staging; no outside credential configuration",()=>{
 for(const file of ["functions/test/rules/rtdb-runtime-binding.json","functions/test/rules/rtdb-locked.rules.json","functions/test/rules/rtdb-locked.rules.test.js","functions/scripts/verified-rtdb-rules-preflight.cjs","functions/package-lock.json","functions/test/verified-rtdb-rules-preflight.test.js","tool/isolated_rtdb_procedural_preflight.test.cjs"])
  assert.match(launcher,new RegExp(file.replaceAll(".","\\.")));
 assert.match(launcher,/git -C "\$repo" show "\$expected_sha:\$relative"/);
 assert.match(launcher,/not-exact-main-workflow-checkout/);
 assert.match(launcher,/ci --ignore-scripts --no-audit --no-fund --registry=https:\/\/registry\.npmjs\.org\//);
 assert.match(launcher,/user_npmrc="\$stage\/public-home\/user\.npmrc"/);
 assert.match(launcher,/global_npmrc="\$stage\/public-home\/global\.npmrc"/);
 assert.match(launcher,/verify-firestore-runtime-symlinks\.py/);
});

test("actual host namespace negative control fails before Java or network action",()=>{
 const inode=name=>String(fs.statSync("/proc/self/ns/"+name).ino);
 const uid=String(process.getuid()),gid=String(process.getgid());assert.notEqual(uid,"0");
 const git=spawnSync("/usr/bin/git",["-C",root,"rev-parse","HEAD"],{encoding:"utf8"});
 const sha=process.env.GITHUB_SHA||(git.status===0?git.stdout.trim():process.env.XMOOD_PROCEDURAL_BASE_SHA);
 assert.match(sha,/^[a-f0-9]{40}$/,"actual checked base SHA required for local candidate negative control");
 const r=spawnSync("/usr/bin/bash",[launcherPath,"--inside",sha,uid,gid,inode("net"),inode("mnt"),inode("pid")],{encoding:"utf8",timeout:10000,env:{PATH:"/usr/sbin:/usr/bin",LC_ALL:"C",HOME:"/nonexistent"}});
 assert.equal(r.status,78,r.stderr);assert.match(r.stderr,/namespace-not-fresh/);
 assert.doesNotMatch(r.stdout,/SAME_NAMESPACE_PRESTART_PROOF_PASS|RTDB_RULES_SAME_NAMESPACE_PASS_ONLY/);
});

test("SDK cannot accidentally load or use the projectId-only RTDB namespace",()=>{
 assert.ok(actualTest.indexOf("requireVerifiedRtdbRulesRoute()")<actualTest.indexOf('require("@firebase/rules-unit-testing")'));
 assert.match(actualTest,/context\.database\(local\.databaseURL\)/);
 assert.doesNotMatch(actualTest,/context\.database\(\)/);
 assert.match(actualTest,/initializeTestEnvironment\(\{projectId:local\.projectId,database:\{host:local\.host,port:local\.port\}\}\)/);
 assert.match(actualTest,/ownerResponse\("\/\.settings\/rules\.json","PUT",locked\)/);
 assert.match(actualTest,/withSecurityRulesDisabled/);
 assert.match(actualTest,/assert\.deepEqual\(found\.val\(\),sentinel\)/);
 assert.match(actualTest,/fresh local namespace required/);
 assert.match(actualTest,/only local synthetic fixture cleanup/);
 assert.doesNotMatch(actualTest,/firebase-admin|https:\/\/mawda-app-2026-default-rtdb/);
});

test("hosted lane is read-only, exact main, no release authorization or unrelated deployment",()=>{
 assert.match(flow,/permissions:\s*\n\s*contents: read/);
 assert.match(flow,/if: github\.ref == 'refs\/heads\/main'/);
 assert.match(flow,/persist-credentials: false/);
 assert.match(flow,/ref: \$\{\{ github\.sha \}\}/);
 assert.match(flow,/uses: actions\/setup-java@v6/);
 assert.match(flow,/force-download: true/);assert.match(flow,/verify-signature: true/);
 assert.match(flow,/run: bash scripts\/run-isolated-rtdb-rules\.sh/);
 assert.doesNotMatch(flow,/firebase deploy|secrets\.|contents: write|id-token: write/);
 assert.match(launcher,/release_authorized=false/);
 assert.match(launcher,/auth_firestore_storage_functions=BLOCKED_OR_NOT_RUN/);
});
