"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {decide}=require("../functions/scripts/dependency-candidate-applicability.cjs");
const p="functions/package.json";
const a={dependencies:{x:"1"},scripts:{test:"a"},engines:{node:"22"}};
test("script-only and semantic no-op changes are explicitly NOT_APPLICABLE",()=>{
 assert.equal(decide("push",[p],a,{...a,scripts:{test:"b"}}).status,"NOT_APPLICABLE");
 assert.equal(decide("push",[p],a,{engines:a.engines,scripts:a.scripts,dependencies:a.dependencies}).status,"NOT_APPLICABLE");
 assert.equal(decide("push",["README.md"]).status,"NOT_APPLICABLE");
});
test("dependency, lock, diagnostic tests/workflows, manual and unknown nonscript metadata trigger candidate",()=>{
 for(const b of [{...a,dependencies:{x:"2"}},{...a,engines:{node:"23"}},{...a,override:{x:"2"}}]) assert.equal(decide("push",[p],a,b).status,"APPLICABLE");
 for(const f of ["functions/package-lock.json","functions/test/dependency-security-compatibility.test.js","tool/dependency_candidate_applicability.test.cjs",".github/workflows/dependency-remediation-candidate.yml",".github/workflows/dependency-security-audit.yml"]) assert.equal(decide("push",[p,f],a,{...a,scripts:{test:"b"}}).status,"APPLICABLE");
 assert.equal(decide("workflow_dispatch").status,"APPLICABLE");
});
test("unknown event, absent paths and unavailable manifest comparison fail closed",()=>{
 assert.throws(()=>decide("pull_request",[]),/UNVERIFIED_TRIGGER/);
 assert.throws(()=>decide("push",null),/UNVERIFIED_TRIGGER/);
 assert.throws(()=>decide("push",[p],null,a),/COMPARISON_UNAVAILABLE/);
});
