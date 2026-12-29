"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),helper=require('../functions/scripts/verified-firebase-auth-preflight.cjs');
const valid={GCLOUD_PROJECT:'mawda-app-2026',FIREBASE_PROJECT_ID:'mawda-app-2026',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'};
test('exact project and numeric loopback only',()=>assert.deepEqual(helper.planAuthRoute(valid).endpoints,{auth:{host:'127.0.0.1',port:9099}}));
test('wrong project, endpoint, credential, non-scope service fail closed',()=>{
 for(const change of [{GCLOUD_PROJECT:'other'},{FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:8080'},{FIREBASE_AUTH_EMULATOR_HOST:'localhost:9099'},{GOOGLE_APPLICATION_CREDENTIALS:'present'},{FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080'},{FIREBASE_STORAGE_EMULATOR_HOST:'127.0.0.1:9199'},{FIREBASE_DATABASE_EMULATOR_HOST:'127.0.0.1:9000'},{FIREBASE_CONFIG:'{}'}])assert.throws(()=>helper.planAuthRoute({...valid,...change}),/BLOCKED/);
});
test('daemon environment strict',()=>{helper.validateDaemonEnvironment('PATH=/usr/sbin:/usr/bin\0HOME=/home/sandbox\0LC_ALL=C\0');for(const bad of ['','PATH=/usr/sbin:/usr/bin\0HOME=/home/sandbox\0LC_ALL=C\0TOKEN=x\0','PATH=/bad\0HOME=/home/sandbox\0LC_ALL=C\0'])assert.throws(()=>helper.validateDaemonEnvironment(bad),/BLOCKED/);});
test('direct or spoofed client invocation fails before SDK import',()=>{
 const p=path.join(root,'functions/test/rules/firebase-auth.test.js');
 for(const env of [valid,{...valid,XMOOD_FIREBASE_AUTH_MODE:'same-process-local-only',XMOOD_AUTH_DAEMON_PID:String(process.pid)}]){
  const r=spawnSync(process.execPath,[p],{env,encoding:'utf8'});assert.notEqual(r.status,0);assert.match(r.stderr,/ISOLATED_FIREBASE_AUTH_BLOCKED/);assert.doesNotMatch(r.stdout+r.stderr,/MODULE_NOT_FOUND|FIREBASE_AUTH_CREDENTIAL_ATTEMPTS_ZERO/);
 }
});
test('direct daemon invocation refuses before importing official emulator',()=>{const r=spawnSync(process.execPath,[path.join(root,'functions/scripts/isolated-auth-daemon.cjs')],{env:{},encoding:'utf8'});assert.equal(r.status,78);assert.match(r.stderr,/ISOLATED_AUTH_DAEMON_BLOCKED/);});
test('launcher source uses exact SHA, fresh kernel namespace, no release authorization',()=>{const s=fs.readFileSync(path.join(root,'scripts/run-isolated-firebase-auth.sh'),'utf8');for(const x of ['--net --mount --pid','--bounding-set=-all','--no-new-privs','FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099','release_authorized=false','runtime-input-not-commit-exact','FIREBASE_AUTH_CREDENTIAL_ATTEMPTS_ZERO'])assert.ok(s.includes(x));assert.doesNotMatch(s,/firebase emulators:|--token|storageBucket:/);});

test('no API key or client login, no role/token injection; official Admin Auth emulator CRUD only',()=>{const s=fs.readFileSync(path.join(root,'functions/test/rules/firebase-auth.test.js'),'utf8');for(const x of ['applicationDefault()','backend.createUser','backend.getUser','backend.updateUser','backend.deleteUser','customClaims'])assert.ok(s.includes(x));assert.doesNotMatch(s,/apiKey:|signInAnonymously|verifyIdToken|createCustomToken|setCustomUserClaims|Bearer owner|connectAuthEmulator/);});
