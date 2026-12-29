"use strict";
// Entry gate must precede any SDK import, including server-side transport.
const {requireVerifiedAdminTransportRoute}=require("../../scripts/verified-firestore-admin-preflight.cjs");
const route=requireVerifiedAdminTransportRoute();
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict"),{randomUUID}=require("node:crypto");
const root=path.resolve(__dirname,"../..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const lock=read("package-lock.json"),firestore=read("node_modules/@google-cloud/firestore/package.json"),gax=read("node_modules/google-gax/package.json");
assert.equal(firestore.version,lock.packages["node_modules/@google-cloud/firestore"].version);
assert.equal(gax.version,lock.packages["node_modules/google-gax"].version);
assert.equal(route.projectId,"mawda-app-2026");
assert.deepEqual(route.endpoints,{firestore:{host:"127.0.0.1",port:8080}});
const {Firestore}=require("@google-cloud/firestore");
test("credential-free Firestore server transport executes isolated write/read/transaction/delete only",async()=>{
  // Official Firestore SDK insecure emulator transport only. No Firebase
  // Admin app, ADC, service account, private key, or generated signer.
  const db=new Firestore({projectId:route.projectId,databaseId:"(default)",host:"127.0.0.1:8080",ssl:false,preferRest:false});
  const ref=db.collection("_xmood_isolated_server_transport_probe").doc(randomUUID());
  try {
    await ref.create({value:1,scope:"isolated-synthetic-probe"});
    assert.equal((await ref.get()).data().value,1);
    await db.runTransaction(async tx=>{const snap=await tx.get(ref);assert.equal(snap.data().value,1);tx.update(ref,{value:2});});
    assert.equal((await ref.get()).data().value,2);
    await ref.delete();
    assert.equal((await ref.get()).exists,false);
  } finally {await db.terminate();}
});
