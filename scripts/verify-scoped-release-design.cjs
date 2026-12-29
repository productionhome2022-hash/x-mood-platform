"use strict";
// Architecture only. This module never executes an SDK, network request,
// deployment or release. Actual evidence verification belongs to an
// independently authorized future gate; a caller's bare PASS is not trusted.
const fs=require("node:fs"),path=require("node:path"),{execFileSync}=require("node:child_process");
const root=path.resolve(__dirname,"..");
const baseline=require("./scope/SCOPED-RESOURCE-EVIDENCE-BASELINE-2026-12-29.json");
const template=require("./scope/SCOPED-RELEASE-DEPENDENCY-TEMPLATE-2026-12-29.json");
const SHA=/^[a-f0-9]{40}$/,DIGEST=/^[a-f0-9]{64}$/;
function exactBinding(key,record,bindings){
 const b=bindings?.[key];
 if(!record || record.id===null || !b || typeof b!=="object") return false;
 // Provider scope key matters even where supplemental bucket names happen
 // to match. A Supabase/Tigris name cannot establish a GCS identity.
 if(b.resourceKey!==key || b.id!==record.id) return false;
 for(const f of ["projectNumber","project","organization","accountId","endpoint","location"])
  if(record[f]!==undefined && b[f]!==record[f])return false;
 return true;
}
function closure(route,graph,resources,active=new Set(),out={routes:new Set(),resources:new Set(),tests:new Set()}){
 if(active.has(route)||!Object.hasOwn(graph,route))throw Error("UNKNOWN_OR_CYCLIC_ROUTE:"+route);
 if(out.routes.has(route))return out;
 active.add(route);out.routes.add(route);
 const row=graph[route];
 if(!Array.isArray(row.depends)||!Array.isArray(row.tests)||!row.tests.length)throw Error("UNSPECIFIED_ROUTE_DEPENDENCY:"+route);
 for(const d of row.depends){
  if(Object.hasOwn(graph,d))closure(d,graph,resources,active,out);
  else if(Object.hasOwn(resources,d))out.resources.add(d);
  else throw Error("UNKNOWN_DEPENDENCY:"+d);
 }
 row.tests.forEach(t=>out.tests.add(t));active.delete(route);return out;
}
function proofMatches(proof,scope,key,kind){
 if(!proof||proof.status!=="PASS"||proof.kind!==kind||proof.key!==key||proof.sourceSha!==scope.sourceSha||proof.artifactSha256!==scope.artifactSha256||proof.registryBlob!==scope.registryBlob)return false;
 return DIGEST.test(proof.evidenceSha256||"") && typeof proof.actualRunId==="string" && /^[1-9][0-9]*$/.test(proof.actualRunId) && proof.synthetic!==true;
}
function evaluate(scope,{actualSourceSha,actualRegistryBlob,registryStatusChanged,verifyEvidence}={}){
 const blocked=[],resources=baseline.resources,graph=template.routes;
 const result={mode:"LOCAL_SCOPE_ARCHITECTURE_ONLY",releaseAuthorized:false,actualEmulatorExecuted:false,actualNetworkAccess:false,blocked,resources:[],routes:[]};
 if(!SHA.test(actualSourceSha||"")||scope?.sourceSha!==actualSourceSha||!DIGEST.test(scope?.artifactSha256||""))blocked.push("STALE_OR_UNPINNED_SOURCE_ARTIFACT");
 if(!SHA.test(actualRegistryBlob||"")||scope?.registryBlob!==actualRegistryBlob)blocked.push("STALE_OR_UNVERIFIED_PROVIDER_REGISTRY");
 if(scope?.defaultRouteAdmission!=="DENY"||scope?.inventoryComplete!==true||template.inventoryComplete!==true)blocked.push("ROUTE_INVENTORY_NOT_PROVEN_COMPLETE");
 if(!Array.isArray(scope?.enabledRoutes)||!Array.isArray(scope?.disabledRoutes)){blocked.push("ROUTE_SCOPE_MISSING");return result;}
 const enabled=new Set(scope.enabledRoutes),disabled=new Set(scope.disabledRoutes);
 if(enabled.size!==scope.enabledRoutes.length||disabled.size!==scope.disabledRoutes.length||[...enabled].some(r=>disabled.has(r)))blocked.push("DUPLICATE_OR_CONFLICTING_ROUTE_SCOPE");
 const declared=new Set([...enabled,...disabled]);
 if(Object.keys(graph).some(r=>!declared.has(r))||[...declared].some(r=>!Object.hasOwn(graph,r)))blocked.push("UNKNOWN_OR_UNCLASSIFIED_ROUTE");
 const verified=(key,kind)=>{
  const p=scope.proofs?.[kind+":"+key];
  return proofMatches(p,scope,key,kind)&&typeof verifyEvidence==="function"&&verifyEvidence(p)===true;
 };
 for(const route of enabled){
  try{
   const c=closure(route,graph,resources);
   for(const dep of c.routes)if(!enabled.has(dep))blocked.push("ENABLED_ROUTE_DEPENDS_ON_DISABLED_OR_UNDECLARED_ROUTE:"+route+":"+dep);
   for(const key of c.resources){
    const r=resources[key];result.resources.push(key);
    if(!exactBinding(key,r,scope.bindings))blocked.push("RESOURCE_ID_UNVERIFIED:"+key);
    if(r.kind==="account"||r.state!=="VERIFIED_RESOURCE"&&r.state!=="VERIFIED_IDENTITY")blocked.push("RESOURCE_NOT_OPERATIONALLY_ACCEPTED:"+key);
    if(!verified(key,"resource"))blocked.push("RESOURCE_EVIDENCE_UNVERIFIED:"+key);
   }
   for(const t of c.tests)if(!verified(t,"test"))blocked.push("APPLICABLE_TEST_EVIDENCE_UNVERIFIED:"+t);
   result.routes.push({route,status:"SCOPE_PROPOSED_NOT_ACCEPTED"});
  }catch(e){blocked.push(e.message);}
 }
 for(const route of disabled){
  for(const kind of template.disabledRouteNegativeCases)
   if(!verified(route+":"+kind,"negative"))blocked.push("DISABLED_ROUTE_UNREACHABILITY_UNVERIFIED:"+route+":"+kind);
  result.routes.push({route,status:"DISABLED_NOT_PROVEN_UNREACHABLE"});
 }
 for(const g of template.requiredGlobalEvidence)if(!verified(g,"global"))blocked.push("GLOBAL_GATE_EVIDENCE_UNVERIFIED:"+g);
 if(registryStatusChanged&&!verified("registry-status-review","global"))blocked.push("UPDATED_REGISTRY_STATUS_REVIEW_UNVERIFIED");
 result.resources=[...new Set(result.resources)];
 result.status=blocked.length?"BLOCKED":"REVIEW_REQUIRED_NO_RELEASE_AUTHORITY";
 return result;
}
function readExactCommittedRegistry(){
 const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",env:{...process.env,GIT_NO_LAZY_FETCH:"1"}});
 const actualSourceSha=git("rev-parse","HEAD").trim();
 const actualRegistryBlob=git("rev-parse",actualSourceSha+":"+baseline.registryPath).trim();
 if(!SHA.test(actualRegistryBlob))throw Error("STALE_OR_UNVERIFIED_PROVIDER_REGISTRY");
 const text=git("show",actualSourceSha+":"+baseline.registryPath);
 // A new registry blob must be independently reviewed for status, not merely
 // contain the same identity literals. Identity baseline is historical evidence.
 const registryStatusChanged=actualRegistryBlob!==baseline.registryBlob;
 for(const [key,r] of Object.entries(baseline.resources)){
  for(const field of ["id","projectNumber","project","organization","accountId","endpoint","location"])
   if(r[field]!==null&&r[field]!==undefined&&!text.includes(r[field]))throw Error("IDENTITY_NOT_IN_COMMITTED_REGISTER:"+key+":"+field);
 }
 return {actualSourceSha,actualRegistryBlob,registryStatusChanged};
}
if(require.main===module){
 const input=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
 // Exact local committed identity, not caller-provided pins. No external
 // evidence verifier or release authorization exists in this design CLI.
 const result=evaluate(input,readExactCommittedRegistry());
 console.log(JSON.stringify(result,null,2));process.exitCode=78;
}
module.exports={exactBinding,closure,proofMatches,evaluate,readExactCommittedRegistry,baseline,template};
