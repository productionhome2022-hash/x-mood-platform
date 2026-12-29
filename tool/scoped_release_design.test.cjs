"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {exactBinding,closure,proofMatches,evaluate,baseline,template}=require("../scripts/verify-scoped-release-design.cjs");
const sha=baseline.observedSource,registry=baseline.registryBlob;
const binding=(k)=>({resourceKey:k,...baseline.resources[k]});
const scope={sourceSha:sha,registryBlob:registry,artifactSha256:"0".repeat(64),defaultRouteAdmission:"DENY",inventoryComplete:false,enabledRoutes:["auth-session","firestore-account"],disabledRoutes:Object.keys(template.routes).filter(x=>!["auth-session","firestore-account"].includes(x)),bindings:{"firebase-project":binding("firebase-project"),"firebase-web-app":binding("firebase-web-app"),"firebase-auth":binding("firebase-auth"),"firebase-firestore":binding("firebase-firestore")}};
const env={actualSourceSha:sha,actualRegistryBlob:registry};
test("actual provider scope keys and exact verified identifiers cannot substitute for absent Firebase GCS",()=>{
 assert.ok(exactBinding("firebase-firestore",baseline.resources["firebase-firestore"],scope.bindings));
 assert.ok(exactBinding("cloudflare-kv-public-config",baseline.resources["cloudflare-kv-public-config"],{"cloudflare-kv-public-config":binding("cloudflare-kv-public-config")}));
 assert.equal(exactBinding("cloudflare-kv-public-config",baseline.resources["cloudflare-kv-public-config"],{"cloudflare-kv-public-config":{...binding("cloudflare-kv-public-config"),id:baseline.resources["cloudflare-account"].id}}),false);
 const fake={...binding("supabase-storage"),resourceKey:"firebase-gcs"};
 assert.equal(exactBinding("firebase-gcs",baseline.resources["firebase-gcs"],{"firebase-gcs":fake}),false);
 assert.equal(exactBinding("tigris-storage",baseline.resources["tigris-storage"],{"tigris-storage":binding("supabase-storage")}),false);
 assert.equal(exactBinding("firebase-firestore",baseline.resources["firebase-firestore"],{"firebase-firestore":{...binding("firebase-firestore"),id:""}}),false);
});
test("transitive dependency closure and disabled route evidence are mandatory",()=>{
 const c=closure("finalizeMediaUpload",template.routes,baseline.resources);
 assert.ok(c.resources.has("firebase-gcs"));assert.ok(c.routes.has("createMediaUploadIntent"));
 const r=evaluate({...scope,enabledRoutes:["finalizeMediaUpload"],disabledRoutes:Object.keys(template.routes).filter(x=>x!=="finalizeMediaUpload")},env);
 assert.ok(r.blocked.some(x=>x.startsWith("ENABLED_ROUTE_DEPENDS_ON_DISABLED")));
 assert.ok(r.blocked.includes("RESOURCE_ID_UNVERIFIED:firebase-gcs"));
 assert.ok(r.blocked.includes("DISABLED_ROUTE_UNREACHABILITY_UNVERIFIED:createMediaUploadIntent:direct-api"));
 assert.throws(()=>closure("unknown",template.routes,baseline.resources),/UNKNOWN_OR_CYCLIC/);
});
test("stale source, registry, synthetic or bare PASS evidence cannot admit route or release",()=>{
 const r=evaluate(scope,{...env,actualRegistryBlob:""});assert.ok(r.blocked.includes("STALE_OR_UNVERIFIED_PROVIDER_REGISTRY"));
 const s=evaluate(scope,{...env,actualSourceSha:""});assert.ok(s.blocked.includes("STALE_OR_UNPINNED_SOURCE_ARTIFACT"));
 const p={status:"PASS",kind:"test",key:"device-auth-admission",sourceSha:sha,artifactSha256:scope.artifactSha256,registryBlob:registry,evidenceSha256:"1".repeat(64),actualRunId:"1",synthetic:true};
 assert.equal(proofMatches(p,scope,p.key,p.kind),false);
 const x=evaluate({...scope,proofs:{"test:device-auth-admission":{...p,synthetic:false}}},env);
 assert.ok(x.blocked.includes("APPLICABLE_TEST_EVIDENCE_UNVERIFIED:device-auth-admission"));
 assert.ok(x.blocked.includes("ROUTE_INVENTORY_NOT_PROVEN_COMPLETE"));
 assert.equal(x.releaseAuthorized,false);assert.equal(x.actualNetworkAccess,false);assert.equal(x.status,"BLOCKED");
});
