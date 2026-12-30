"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const root=path.resolve(__dirname,".."),entry="functions/test/integration/email-verification-renewal.integration.test.js";
const {planAuthFirestoreRoute,validateDaemonEnvironment,parseKernelEphemeralRange,validateListenerInventory,describeListenerInventory}=require("../functions/scripts/verified-auth-firestore-business-preflight.cjs");
const good=()=>({GCLOUD_PROJECT:"mawda-app-2026",FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080",FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:9099",FIRESTORE_ENABLE_TRACING:"off"});
test("combined scope requires exact official project and both precise emulator endpoints; never a Storage substitute",()=>{
 assert.deepEqual(planAuthFirestoreRoute(good()).endpoints,{firestore:{host:"127.0.0.1",port:8080},auth:{host:"127.0.0.1",port:9099}});
 for(const env of [{},{...good(),FIREBASE_AUTH_EMULATOR_HOST:undefined},{...good(),FIRESTORE_EMULATOR_HOST:undefined},{...good(),GCLOUD_PROJECT:""},{...good(),FIREBASE_PROJECT_ID:"other"},{...good(),FIRESTORE_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:8080"},{...good(),FIREBASE_AUTH_EMULATOR_HOST:"auth.example:9099"},{...good(),GOOGLE_APPLICATION_CREDENTIALS:"present"},{...good(),FIREBASE_CONFIG:"{}"},{...good(),FIREBASE_STORAGE_EMULATOR_HOST:"127.0.0.1:9199"},{...good(),FIREBASE_DATABASE_EMULATOR_HOST:"127.0.0.1:9000"},{...good(),FUNCTIONS_EMULATOR_HOST:"127.0.0.1:5001"},{...good(),FIRESTORE_ENABLE_TRACING:"on"}])assert.throws(()=>planAuthFirestoreRoute(env));
});
test("real host combined entry and duplicate/spoofed daemon flags fail before any SDK import",()=>{
 const file=path.join(root,entry),plain=spawnSync(process.execPath,[file],{env:good(),encoding:"utf8"});assert.notEqual(plain.status,0);assert.match(plain.stderr,/LAUNCHER_MODE_MISSING/);
 const env={...good(),XMOOD_AUTH_FIRESTORE_BUSINESS_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_AUTH_DAEMON_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;}
 const duplicate=spawnSync(process.execPath,[file],{env,encoding:"utf8"});assert.notEqual(duplicate.status,0);assert.match(duplicate.stderr,/EMULATOR_PID_MISSING_OR_SAME/);
 env.XMOOD_AUTH_DAEMON_PID=String(process.ppid);const spoof=spawnSync(process.execPath,[file],{env,encoding:"utf8"});assert.notEqual(spoof.status,0);assert.match(spoof.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);
 for(const r of [plain,duplicate,spoof])assert.doesNotMatch(r.stdout,/SAME_PROCESS_AUTH_FIRESTORE_BUSINESS_PREFLIGHT_PASS|AUTH_FIRESTORE_EMAIL_RENEWAL_CREDENTIAL_ATTEMPTS_ZERO/);
});
test("both daemons must prove exact command, env, namespace, UID and listener ownership",()=>{
 const minimal="PATH=/usr/sbin:/usr/bin\0HOME=/home/sandbox\0LC_ALL=C\0";assert.doesNotThrow(()=>validateDaemonEnvironment(minimal));assert.throws(()=>validateDaemonEnvironment(minimal+"EXTRA=present\0"));assert.throws(()=>validateDaemonEnvironment(minimal+"HOME=/home/sandbox\0"));
 const pre=fs.readFileSync(path.join(root,"functions/scripts/verified-auth-firestore-business-preflight.cjs"),"utf8");
 for(const marker of ["authDaemon !== expected","AUTH_DAEMON_COMMAND_MISMATCH","DAEMON_COMMAND_MISMATCH","DAEMON_LISTENER_NOT_OWNED","DAEMON_OR_PROCESS_UID_MISMATCH","CREDENTIAL_PATH_NOT_ISOLATED","EMULATOR_LISTENER_SCOPE_NOT_EXACT","READONLY_INPUT_NOT_PROVEN"])assert.ok(pre.includes(marker),marker);
 assert.match(pre,/\["self", emulatorPid, authPid\]/);assert.match(pre,/JAVA_DAEMON_COMMAND_MISMATCH/);
});
test("separate runner mounts, stages, hashes only fixed email renewal and verified daemon script; existing gates remain blocked",()=>{
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-auth-firestore-business.sh"),"utf8"),pre=fs.readFileSync(path.join(root,"functions/scripts/verified-auth-firestore-business-preflight.cjs"),"utf8"),w=fs.readFileSync(path.join(root,".github/workflows/isolated-auth-firestore-business.yml"),"utf8");
 for(const relative of [entry,"functions/scripts/isolated-auth-daemon.cjs","functions/scripts/verified-auth-firestore-business-preflight.cjs"]){
  const absolute="/work/"+relative;assert.ok(p.includes(absolute+":*|"));assert.equal(p.split("\n").filter(l=>l.includes("for target in")&&l.includes(absolute)).length,2);assert.equal(p.split("\n").filter(l=>l.includes("for relative in")&&l.includes(relative)).length,4);assert.ok(pre.includes('"'+absolute+'"'));assert.ok(w.includes('"'+relative+'"'));
 }
 assert.match(p,/--test --test-concurrency=1 --test-reporter=tap \/work\/functions\/test\/integration\/email-verification-renewal.integration.test.js/);
 assert.match(p,/--websocket_port 9150 --webchannel_port 9151 --project_id mawda-app-2026 --single_project_mode true/);assert.match(p,/FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099/);
 assert.match(p,/firebase-tools\/lib\/emulator\/auth\/index.js/);assert.match(p,/firebase-tools\/lib\/emulator\/auth\/server.js/);
 assert.match(p,/release_authorized=false/);assert.match(p,/generic_admin_injection=NOT_RUN/);assert.match(p,/email_delivery_link_redemption=NOT_RUN/);assert.match(p,/storage=BLOCKED_OR_NOT_RUN/);
 assert.match(w,/permissions:\n  contents: read/);assert.match(w,/persist-credentials: false/);assert.match(w,/ref: \$\{\{ github.sha \}\}/);assert.doesNotMatch(w,/id-token: write|secrets\.|firebase deploy|gcloud auth|billing/);
 const generic=fs.readFileSync(path.join(root,"functions/scripts/verify-local-emulator-launch.cjs"),"utf8");assert.match(generic,/PRODUCTION_STORAGE_RESOURCE_ID_UNVERIFIED/);assert.match(generic,/ADMIN_EMULATOR_CLIENT_INJECTION_NOT_IMPLEMENTED/);
});
test("official Admin default app is injected after actual dual proof; real local sign-in is exact and no email is sent",()=>{
 const s=fs.readFileSync(path.join(root,entry),"utf8");
 assert.ok(s.indexOf("requireVerifiedAuthFirestoreRoute()")<s.indexOf('require("firebase-admin/app")'));assert.ok(s.indexOf("injectedDb.settings(")<s.indexOf('require("../../lib/index")'));
 assert.match(s,/const credential=applicationDefault\(\)/);assert.match(s,/assert.strictEqual\(db,injectedDb/);assert.match(s,/assert.strictEqual\(auth,getAuth\(app\)\)/);assert.match(s,/credentialAttempts,0/);assert.match(s,/networkAttempts,0/);
 assert.match(s,/auth.createUser\(\{ uid, email, emailVerified: true \}\)/);assert.equal((s.match(/auth.createUser\(\{ uid, email, emailVerified: true, password \}\)/g)||[]).length,2);
 const exact='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=isolated-emulator-required-placeholder';
 assert.equal(s.split(exact).length,2);assert.doesNotMatch(s.replace(exact,"LOCAL_AUTH_ENDPOINT"),/password:\s*["']|createCustomToken\(|signInWith|sendEmailVerification\(|sendSignInLinkToEmail/);
 assert.match(s,/Local emulator fixture changes verified state/);
});

test("exact five owned listeners including one ephemeral backend; reject unknown, shared and invalid range",()=>{
 const header="header\n",row=(address,inode,state="0A")=>`0: ${address} 00000000:0000 ${state} 0 0 0 0 0 ${inode}\n`;
 const valid=[row("0100007F:1F90",101),row("0100007F:238B",102),row("0100007F:23BE",103),row("0100007F:23BF",104),row("0100007F:9331",105)];
 const java=new Set(["socket:[101]","socket:[103]","socket:[104]","socket:[105]"]),auth=new Set(["socket:[102]"]);
 const verify=(r,a=java,b=auth,v6=header,range="32768\t60999\n",reserved="\n",port="37681")=>validateListenerInventory(header+r.join(""),v6,a,b,range,reserved,port);
 assert.equal(verify(valid),37681);
 assert.equal(verify([...valid,row("0100007F:DEAD",999,"01")]),37681);
 assert.equal(verify([...valid.slice(0,4),row("0100007F:ABCD",105)],java,auth,header,"32768 60999\n","","43981"),43981);
 assert.throws(()=>verify(valid.slice(0,4)),/SCOPE_NOT_EXACT/);
 assert.throws(()=>verify([...valid,row("0100007F:ABCD",106)]),/SCOPE_NOT_EXACT/);
 assert.throws(()=>verify([...valid.slice(0,4),row("00000000:9331",105)]),/SCOPE_NOT_EXACT/);
 assert.throws(()=>verify([...valid.slice(0,4),row("0200007F:9331",105)]),/SCOPE_NOT_EXACT/);
 assert.throws(()=>verify(valid,java,auth,header+row("00000000000000000000000000000000:23BF",106)),/SCOPE_NOT_EXACT/);
 assert.throws(()=>verify([...valid.slice(0,4),row("0100007F:23BE",105)]),/SCOPE_NOT_EXACT/);
 assert.throws(()=>verify([...valid.slice(0,4),row("0100007F:9331",103)]),/INODE_MISSING/);
 assert.throws(()=>verify(valid,new Set(["socket:[101]","socket:[103]","socket:[104]"]),new Set(["socket:[102]","socket:[105]"])),/NOT_OWNED/);
 assert.throws(()=>verify(valid,java,new Set(["socket:[102]","socket:[105]"])),/OWNER_AMBIGUOUS/);
 assert.throws(()=>verify(valid,new Set(["socket:[101]","socket:[103]","socket:[104]"]),auth),/NOT_OWNED/);
 assert.throws(()=>verify(valid,java,auth,header,"40000 60999\n"),/OUTSIDE_KERNEL_RANGE/);
 assert.throws(()=>verify(valid,java,auth,header,"32768 60999\n","37681\n"),/OUTSIDE_KERNEL_RANGE/);
 assert.throws(()=>verify(valid,java,auth,header,"32768 60999\n","37000-38000\n"),/OUTSIDE_KERNEL_RANGE/);
 assert.throws(()=>verify(valid,java,auth,header,"32768 60999\n","", "37682"),/PORT_CHANGED/);
 assert.throws(()=>verify(valid,java,auth,header,"32768 60999\n","", ""),/PORT_CHANGED/);
 assert.deepEqual(parseKernelEphemeralRange("32768 60999\n","9150,37000-38000\n"),{lower:32768,upper:60999,reserved:[[9150,9150],[37000,38000]]});
 for(const range of ["","0 65535","1000 60999","32768 70000","60999 32768","32768 60999 extra","32768 60999\n32768 60999"])assert.throws(()=>parseKernelEphemeralRange(range,""),/RANGE_INVALID/);
 for(const reserved of ["0","65536","38000-37000","1,","1,,2","1 2","oops"])assert.throws(()=>parseKernelEphemeralRange("32768 60999",reserved),/RESERVED_PORTS_INVALID/);
 const runner=fs.readFileSync(path.join(root,"scripts/run-isolated-auth-firestore-business.sh"),"utf8");
 assert.match(runner,/ip_local_port_range/);assert.match(runner,/ip_local_reserved_ports/);
 assert.match(runner,/extra-internal-listener/);assert.match(runner,/listener-owner-not-exact/);
 assert.match(runner,/XMOOD_PROOF_INTERNAL_GRPC_PORT="\$backend_port"/);
 assert.match(runner,/internal-grpc-child-proof-missing/);
});
test("diagnostic projects fixed vocabulary only: no addresses, inode, PIDs or extra socket admission",()=>{
 const header="header\n",row=(address,inode,state="0A")=>`0: ${address} 00000000:0000 ${state} 0 0 0 0 0 ${inode}\n`;
 const raw=header+row("0100007F:1F90",111111)+row("0100007F:ABCD",222222)+row("00000000:23BF",333333)+row("05040302:238B",444444);
 const v6=header+row("00000000000000000000000001000000:ABCD",555555),java=new Set(["socket:[111111]","socket:[222222]","socket:[333333]","socket:[555555]"]),auth=new Set(["socket:[333333]"]);
 const lines=describeListenerInventory(raw,v6,java,auth);
 assert.deepEqual(lines,[
  "LISTENER_DIAGNOSTIC family=ipv4 address_class=loopback port=8080 owner=firestore_only",
  "LISTENER_DIAGNOSTIC family=ipv4 address_class=loopback port=43981 owner=firestore_only",
  "LISTENER_DIAGNOSTIC family=ipv4 address_class=wildcard port=9151 owner=both",
  "LISTENER_DIAGNOSTIC family=ipv4 address_class=other port=9099 owner=unknown",
  "LISTENER_DIAGNOSTIC family=ipv6 address_class=loopback port=43981 owner=firestore_only",
 ]);
 assert.doesNotMatch(lines.join("\n"),/0100007F|222222|05040302|socket:/);
 assert.throws(()=>validateListenerInventory(raw,v6,java,auth),/SCOPE_NOT_EXACT/);
 assert.deepEqual(describeListenerInventory(header+row("raw-secret",111),header,java,auth),["LISTENER_DIAGNOSTIC inventory=MALFORMED_OR_UNAVAILABLE"]);
 assert.deepEqual(describeListenerInventory(header+row("0100007F:ABCD",111).repeat(17),header,java,auth),["LISTENER_DIAGNOSTIC inventory=WITHHELD_EXCESS_COUNT"]);
 const launcher=fs.readFileSync(path.join(root,"scripts/run-isolated-auth-firestore-business.sh"),"utf8");
 assert.match(launcher,/diagnose_listeners; fail "non-scope-listener"/);
 assert.match(launcher,/diagnose_listeners; fail "non-IPv4-listener"/);
 assert.match(launcher,/diagnose_listeners; fail "combined-emulator-readiness-timeout"/);
});

test("renewal notification requests require exact locally verified claims and reject foreign issuer, audience, provider and UID",()=>{
 const s=fs.readFileSync(path.join(root,entry),"utf8");
 const match=s.match(/\/\/ BEGIN_LOCAL_RENEWAL_CLAIM_VALIDATION\n([\s\S]*?)\/\/ END_LOCAL_RENEWAL_CLAIM_VALIDATION/);
 assert.ok(match);const validate=new Function("assert",match[1]+"\nreturn assertVerifiedLocalRenewalClaims;")(assert);
 const project="mawda-app-2026",uid="fixture-user",email="fixture@example.invalid",token={uid,sub:uid,aud:project,iss:"https://securetoken.google.com/"+project,email,email_verified:true,firebase:{sign_in_provider:"password"}};
 // Pure negative fixtures exercise only the local post-verification validator;
 // none is used as a Firebase credential or passed to a callable.
 assert.doesNotThrow(()=>validate(token,uid,email,true,project));
 for(const t of [{...token,aud:"foreign-project"},{...token,iss:"https://other.invalid/"+project},{...token,uid:"other"},{...token,sub:"other"},{...token,email:"different@example.invalid"},{...token,email_verified:false},{...token,firebase:{sign_in_provider:"anonymous"}},{...token,firebase:undefined}])assert.throws(()=>validate(t,uid,email,true,project));
 assert.throws(()=>validate(token,uid,email,true,"other-project"));
 const helper=s.slice(s.indexOf("async function freshLocalAuthRequest"),s.indexOf('test("actual server renewal'));
 assert.match(helper,/assert\.deepEqual\(route\.endpoints\.auth, \{host:"127\.0\.0\.1",port:9099\}\)/);
 assert.match(helper,/fetch\("http:\/\/127\.0\.0\.1:9099\/identitytoolkit\.googleapis\.com\/v1\/accounts:signInWithPassword\?key=isolated-emulator-required-placeholder"/);
 assert.match(helper,/auth\.verifyIdToken\(result\.idToken,true\)/);
 assert.ok(helper.indexOf("auth.verifyIdToken(")<helper.indexOf("assertVerifiedLocalRenewalClaims("));assert.ok(helper.indexOf("auth.getUser(")<helper.indexOf("return {data,auth:{uid,token}}"));
 assert.doesNotMatch(helper,/console\.|logger\.|https:\/\/[^"+]+/);
 assert.match(s,/lastVerifiedAtMs = expiryMs - EMAIL_VERIFICATION_CYCLE_MS/);
 assert.match(s,/getMyNotifications\.run\(request\(uid\)\).*permission-denied/);
 assert.match(s,/getMyNotifications\.run\(unverifiedRequest\).*permission-denied/);
 assert.match(s,/getMyNotifications\.run\(verifiedBlockedRequest\).*permission-denied/);
 assert.match(s,/renewedWarning\.isRead,true/);
});
