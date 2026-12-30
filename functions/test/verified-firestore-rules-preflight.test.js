"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const {planRulesRoute,validateDaemonEnvironment}=require("../scripts/verified-firestore-rules-preflight.cjs");
const good=()=>({GCLOUD_PROJECT:"mawda-app-2026",FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080",FIRESTORE_ENABLE_TRACING:"off"});
test("pure isolated Rules route accepts only actual project and numeric Firestore loopback",()=>{
  assert.deepEqual(planRulesRoute(good()),{projectId:"mawda-app-2026",endpoints:{firestore:{host:"127.0.0.1",port:8080}}});
});
test("reject missing or invalid project identity, wrong port, wildcard host, other emulator endpoints and tracing",()=>{
  for (const env of [{},{...good(),GCLOUD_PROJECT:null},{...good(),FIRESTORE_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIRESTORE_EMULATOR_HOST:"0.0.0.0:8080"},{...good(),FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_STORAGE_EMULATOR_HOST:"127.0.0.1:9199"},{...good(),FIRESTORE_ENABLE_TRACING:"on"}]) assert.throws(()=>planRulesRoute(env));
});
test("exact routing alone cannot start a test process without verified runtime isolation",()=>{
  const {spawnSync}=require("node:child_process");
  const p=require.resolve("../scripts/verified-firestore-rules-preflight.cjs");
  const r=spawnSync(process.execPath,["-e","require("+JSON.stringify(p)+").requireVerifiedRulesRoute()"],{env:good(),encoding:"utf8"});
  assert.equal(r.status,1);assert.match(r.stderr,/LAUNCHER_MODE_MISSING/);assert.doesNotMatch(r.stdout,/PREFLIGHT_PASS/);
});

test("daemon environment is exactly the three explicitly provided noncredential names and values",()=>{
  const minimal="PATH=/usr/sbin:/usr/bin\0HOME=/home/sandbox\0LC_ALL=C\0";
  assert.doesNotThrow(()=>validateDaemonEnvironment(minimal));
  assert.throws(()=>validateDaemonEnvironment(minimal+"OLDPWD=/\0"),/DAEMON_ENV_NOT_MINIMAL:OLDPWD/);
  assert.throws(()=>validateDaemonEnvironment(minimal+"UNEXPECTED_ENV=not-reported\0"),error=>error.message.includes("DAEMON_ENV_NOT_MINIMAL:UNEXPECTED_ENV")&&!error.message.includes("not-reported"));
  assert.throws(()=>validateDaemonEnvironment(minimal+"PATH=/usr/sbin:/usr/bin\0"),/DAEMON_ENV_DUPLICATE:PATH/);
  assert.throws(()=>validateDaemonEnvironment(minimal.replace("HOME=/home/sandbox","HOME=/")),/DAEMON_ENV_VALUE_MISMATCH:HOME/);
  assert.throws(()=>validateDaemonEnvironment(minimal.replace("LC_ALL=C\0","")),/DAEMON_ENV_MISSING:LC_ALL/);
  assert.throws(()=>validateDaemonEnvironment(minimal.slice(0,-1)),/DAEMON_ENV_MALFORMED/);
});

test("privacy self-read rules and actual Rules SDK fixtures track the exact canonical policy revision and hash",()=>{
  const fs=require("node:fs"),path=require("node:path");
  const read=p=>fs.readFileSync(path.resolve(__dirname,p),"utf8");
  const source=read("../src/privacy-acknowledgement.ts");
  const rules=read("../../firestore.rules");
  const fixture=read("./rules/firestore.rules.test.js");
  const matchExactly=(text,expression)=>{
    const matches=[...text.matchAll(expression)];
    assert.equal(matches.length,1,"canonical constant must appear exactly once");
    return matches[0][1];
  };
  const version=matchExactly(source,/export const PRIVACY_POLICY_VERSION\s*=\s*"([^"]+)";/g);
  const hash=matchExactly(source,/export const PRIVACY_POLICY_SHA256\s*=\s*"([a-f0-9]{64})";/g);
  assert.match(source,/export const PRIVACY_POLICY_HASH\s*=\s*PRIVACY_POLICY_SHA256;/);
  assert.equal(matchExactly(rules,/function privacyPolicyVersion\(\)\s*\{\s*return '([^']+)';\s*\}/g),version);
  assert.equal(matchExactly(rules,/function privacyPolicyHash\(\)\s*\{\s*return '([a-f0-9]{64})';\s*\}/g),hash);
  assert.equal(matchExactly(fixture,/const privacyVersion="([^"]+)";/g),version);
  assert.equal(matchExactly(fixture,/const privacyHash="([a-f0-9]{64})";/g),hash);
  const start=rules.indexOf("match /privacyAcknowledgements/{acknowledgementId}");
  const stop=rules.indexOf("// Platform financial records",start);
  assert.ok(start>=0&&stop>start);
  const scoped=rules.slice(start,stop);
  assert.equal((scoped.match(/allow get:/g)||[]).length,1);
  assert.equal((scoped.match(/allow list, create, update, delete: if false;/g)||[]).length,1);
  assert.equal((scoped.match(/allow /g)||[]).length,2);
  assert.match(scoped,/acknowledgementId == request.auth.uid \+ '_' \+ privacyPolicyVersion\(\)/);
  assert.match(scoped,/data.uid == request.auth.uid/);
  assert.match(scoped,/data.policyVersion == privacyPolicyVersion\(\)/);
  assert.match(scoped,/data.policyHash == privacyPolicyHash\(\)/);
  assert.match(scoped,/request.auth.token.email_verified == true/);
  assert.match(scoped,/data.keys\(\).hasOnly\(/);
});
