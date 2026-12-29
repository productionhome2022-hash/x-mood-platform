"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {plan}=require("../scripts/emulator-dependency-plan.cjs");
const scripts=require("../package.json").scripts;
test("inventory covers actual canonical and extra suites without labeling any executed or passed",()=>{
 const p=plan(scripts);
 assert.equal(p.status,"INVENTORY_ONLY");assert.equal(p.actualEmulatorExecuted,false);assert.equal(p.releaseAuthorized,false);
 assert.equal(p.rows.length,36);
 assert.ok(p.rows.every(r=>r.status==="BLOCKED"));
 const storage=p.rows.find(r=>r.name==="test:rules");
 assert.ok(storage.dependencies.includes("verified-production-storage-id"));
 assert.ok(!storage.dependencies.includes("injected-admin-client"));
 const firestore=p.rows.find(r=>r.name==="test:wallet-store-integration");
 assert.ok(firestore.dependencies.includes("injected-admin-client"));
 assert.ok(!firestore.dependencies.includes("verified-production-storage-id"));
 assert.equal(p.rows.find(r=>r.name==="test").classification,"MIXED_REQUIRES_SPLIT");
});
test("new emulator command, unknown service, missing pretest and changed backup command fail closed",()=>{
 assert.throws(()=>plan({...scripts,"test:novel":scripts["test:rules"]}),/UNINVENTORIED/);
 assert.throws(()=>plan({...scripts,"test:rules":scripts["test:rules"].replace("firestore,storage","unknown")}),/UNKNOWN_SERVICE/);
 assert.throws(()=>plan({...scripts,"pretest:rules":""}),/UNGUARDED/);
 assert.throws(()=>plan({...scripts,"test:emulator-backup-restore":"node other.cjs"}),/CHANGED/);
});
