"use strict";
// Read-only candidate diagnostic applicability. Not a security/release gate.
const fs=require("node:fs");
const {isDeepStrictEqual}=require("node:util");
const {execFileSync}=require("node:child_process");
const path=require("node:path");
const ROOT=path.resolve(__dirname,"../..");
const MANIFEST="functions/package.json";
const EXACT=new Set(["functions/package-lock.json","functions/test/dependency-security-compatibility.test.js","functions/scripts/dependency-candidate-applicability.cjs","tool/dependency_candidate_applicability.test.cjs",".github/workflows/dependency-remediation-candidate.yml",".github/workflows/dependency-security-audit.yml"]);
function decide(event,paths,before,after) {
  if(event==="workflow_dispatch") return {status:"APPLICABLE",reason:"EXPLICIT_MANUAL_DIAGNOSTIC"};
  if(event!=="push" || !Array.isArray(paths)) throw Error("UNSUPPORTED_OR_UNVERIFIED_TRIGGER");
  if(paths.some(p=>EXACT.has(p))) return {status:"APPLICABLE",reason:"DEPENDENCY_LOCK_TEST_OR_DIAGNOSTIC_WORKFLOW_CHANGED"};
  if(!paths.includes(MANIFEST)) return {status:"NOT_APPLICABLE",reason:"NO_DEPENDENCY_CANDIDATE_INPUT_CHANGED"};
  if(!before || !after || typeof before!=="object" || typeof after!=="object" || Array.isArray(before) || Array.isArray(after)) throw Error("MANIFEST_COMPARISON_UNAVAILABLE");
  const withoutScripts=o=>Object.fromEntries(Object.entries(o).filter(([k])=>k!=="scripts"));
  if(isDeepStrictEqual(withoutScripts(before),withoutScripts(after)))
    return {status:"NOT_APPLICABLE",reason:"MANIFEST_SCRIPT_ONLY_OR_SEMANTICALLY_UNCHANGED"};
  // Unknown package metadata is deliberately conservative, not silently skipped.
  return {status:"APPLICABLE",reason:"DEPENDENCY_OR_OTHER_NONSCRIPT_MANIFEST_INPUT_CHANGED"};
}
function git(...args){return execFileSync("git",args,{cwd:ROOT,encoding:"utf8"});}
function inspect(event,sha,before,ref) {
  if(ref!=="refs/heads/main" || !/^[a-f0-9]{40}$/.test(sha||"") || git("rev-parse","HEAD").trim()!==sha) throw Error("EXACT_MAIN_CHECKOUT_REQUIRED");
  if(event==="workflow_dispatch") return decide(event);
  if(event!=="push" || !/^[a-f0-9]{40}$/.test(before||"") || /^0+$/.test(before)) throw Error("EXACT_PUSH_BEFORE_REQUIRED");
  git("merge-base","--is-ancestor",before,sha);
  const paths=git("diff","--name-only","--no-renames","-z",before,sha).split("\0").filter(Boolean);
  if(!paths.includes(MANIFEST) || paths.some(p=>EXACT.has(p))) return decide(event,paths);
  return decide(event,paths,JSON.parse(git("show",before+":"+MANIFEST)),JSON.parse(git("show",sha+":"+MANIFEST)));
}
if(require.main===module){
  const result=inspect(process.env.GITHUB_EVENT_NAME,process.env.GITHUB_SHA,process.env.XMOOD_PUSH_BEFORE,process.env.GITHUB_REF);
  const report={...result,sourceSha:process.env.GITHUB_SHA,releaseAuthorized:false,diagnosticOnly:true};
  fs.writeFileSync("dependency-candidate-applicability.json",JSON.stringify(report,null,2)+"\n");
  fs.appendFileSync(process.env.GITHUB_OUTPUT,"status="+result.status+"\n");
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,"## Dependency candidate applicability (diagnostic only)\n\n"+result.status+" — "+result.reason+"\n\nNo release authorization is implied.\n");
  console.log(JSON.stringify(report));
}
module.exports={decide,inspect};
