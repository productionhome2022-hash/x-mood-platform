'use strict';
// An early exit is permitted ONLY for a byte-for-byte, mode-for-mode identical
// historical packaging closure and a reproducible recorded accepted manifest.
// This is NOT a readback of current Hosting, provider health or release authority.
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const builder=require('./build.cjs');
const RECORD='scripts/landing-only/verified-provider-state.json';
const PROJECT='mawda-app-2026', SITE='x-mood-platform';
const CHANNEL='projects/'+PROJECT+'/sites/'+SITE+'/channels/live';
const DECISION='344669b6c2dc99e0319cf98ef80d78bd4e96cc510bdf6aa375046cef01f4e843';
const RULE_DECISION='c6a41e0729774142d170b9f80df46121c4388a064962ea271a4c43e3ddb6d571';
// This reviewed generator is self-contained except for named Git files and
// Node built-ins. An evolved generator must undergo closure review before an
// early skip is allowed, including if it gains new transitive dependencies.
const REVIEWED_GENERATOR_SHA256='4e65b1bdee32619184cb38c9e22e3420e22d21ebc57b688970b93cbe7ede4ff5';
const sha=/^[a-f0-9]{40}$/;
const digest=/^[a-f0-9]{64}$/;
const number=/^[1-9][0-9]*$/;
const closure=Object.freeze([
  'scripts/landing-only/build.cjs',
  'scripts/landing-only/verify.cjs',
  'tool/landing_only.test.cjs',
  'scripts/landing-only/verified-visual-acceptance.json',
  '.firebaserc',
  ...Object.values(builder.mapping),
  // A derivative-based generator reads original brand bytes and the
  // derivative manifest too, although those inputs are not deployed directly.
  // Preserve closure for the reviewed legacy generator in historical fixtures.
  ...(builder.mapping['brand/logo.png']==='scripts/landing-only/brand/logo.png' ||
      builder.mapping['brand/wordmark.png']==='scripts/landing-only/brand/wordmark.png'
    ? ['scripts/landing-only/brand/derivatives.json',
       'assets/X-MOOD-PLATFORM-official-transparent.png',
       'assets/X-MOOD-PLATFORM-official-horizontal-wordmark.png'] : []),
]);
const check=(condition,reason)=>{if(!condition)throw Error(reason);};
function historicalEvidence(record,current){
  check(record?.schema==='xmood-landing-provider-state-v1' &&
    record.scopeDecisionEvidenceSha256===DECISION &&
    record.rulesCorrectionDecisionEvidenceSha256===RULE_DECISION &&
    record.projectId===PROJECT && record.projectNumber==='697303475139' &&
    record.siteId===SITE && record.newSiteState==='SCOPED_LANDING_LIVE_VERIFIED' && !Object.hasOwn(record,'scopedCompositeLiveReleaseEvidence'),
    'HISTORICAL_RECORD_IDENTITY_NOT_PROVEN');
  const e=record.scopedLiveReleaseEvidence;
  check(e && Object.keys(e).sort().join(',')===
    ['sourceSha','manifestSha256','buildRunId','releaseRunId','liveEvidenceArtifactId','liveEvidenceArtifactSha256','hostingReleaseIdentity'].sort().join(',') &&
    typeof e.sourceSha==='string' && sha.test(e.sourceSha) && e.sourceSha!==current &&
    typeof e.manifestSha256==='string' && digest.test(e.manifestSha256) &&
    typeof e.liveEvidenceArtifactSha256==='string' && digest.test(e.liveEvidenceArtifactSha256) &&
    [e.buildRunId,e.releaseRunId,e.liveEvidenceArtifactId].every(v=>typeof v==='string' && number.test(v)),
    'HISTORICAL_RECORD_FINGERPRINT_NOT_PROVEN');
  const i=e.hostingReleaseIdentity;
  check(i && Object.keys(i).sort().join(',')==='channel,release,version' &&
    i.channel===CHANNEL && typeof i.release==='string' && i.release.startsWith(CHANNEL+'/releases/') &&
    number.test(i.release.slice((CHANNEL+'/releases/').length)) &&
    typeof i.version==='string' && /^projects\/mawda-app-2026\/sites\/x-mood-platform\/versions\/[a-f0-9]+$/.test(i.version),
    'HISTORICAL_HOSTING_RESOURCE_NOT_PROVEN');
  return e;
}
function result(current, readExactRecord, ancestor, blob, currentFiles, manifestHash){
  try{
    check(typeof current==='string' && sha.test(current),'CURRENT_SHA_NOT_EXACT');
    const record=readExactRecord(current);
    const before=historicalEvidence(record,current);
    check(ancestor(before.sourceSha,current),'HISTORICAL_SOURCE_NOT_ANCESTOR');
    // Build/mapping/config code must itself match before its current package
    // reconstruction can be used to compare against the historical manifest.
    for(const file of closure){
      const previous=blob(before.sourceSha,file), now=blob(current,file);
      check(previous && now && previous===now,'PACKAGING_CLOSURE_CHANGED_OR_UNKNOWN');
    }
    const files=currentFiles(current);
    check(manifestHash(before.sourceSha,files)===before.manifestSha256,'HISTORICAL_MANIFEST_NOT_REPRODUCIBLE');
    return {status:'NO_CANDIDATE_HISTORICAL_PACKAGE_UNCHANGED',priorSourceSha:before.sourceSha,
      currentSourceSha:current, historicalManifestSha256:before.manifestSha256,
      currentProviderState:'NOT_CHECKED',currentLiveState:'NOT_CHECKED',releaseAuthorized:false};
  }catch(_){
    // No errors, missing history or malformed identities can produce NO_CANDIDATE.
    // The full independent actual predecessor gate must run instead.
    return {status:'REQUIRES_ACTUAL_PREDECESSOR_CHECK',releaseAuthorized:false};
  }
}
function git(...args){return execFileSync('git',['-C',builder.root,...args],{maxBuffer:24*1024*1024,stdio:['ignore','pipe','pipe'],env:{...process.env,GIT_NO_LAZY_FETCH:'1'}});}
function blob(source,file){
  const tree=git('ls-tree',source,'--',file).toString().trimEnd();
  const match=/^(100644|100755) blob ([a-f0-9]{40})\t(.+)$/.exec(tree);
  check(match && match[3]===file,'MISSING_OR_UNSAFE_PACKAGING_BLOB');
  const local=path.join(builder.root,file);
  // Current local content/file kind must not differ from checked-out source.
  if(source===builder.head()){
    check(fs.lstatSync(local).isFile() && fs.readFileSync(local).equals(git('show',source+':'+file)),'LOCAL_PACKAGING_BYTES_NOT_EXACT');
  }
  return match[1]+':'+match[2];
}
function inspect(){
  const current=builder.head();
  return result(current, source=>{
    const generator=git('show',source+':scripts/landing-only/build.cjs');
    check(builder.sha256(generator)===REVIEWED_GENERATOR_SHA256,'PACKAGING_GENERATOR_REVIEW_REQUIRED');
    const local=path.join(builder.root,RECORD), committed=git('show',source+':'+RECORD);
    check(fs.lstatSync(local).isFile() && fs.readFileSync(local).equals(committed),'LOCAL_HISTORICAL_RECORD_NOT_EXACT');
    return JSON.parse(committed);
  },(before,now)=>{
    git('cat-file','-e',before+'^{commit}');
    check(git('cat-file','-t',before).toString().trim()==='commit','HISTORICAL_NOT_COMMIT');
    git('merge-base','--is-ancestor',before,now);
    return true;
  },blob, builder.expected,(before,files)=>builder.sha256(builder.manifest(before,files)));
}
if(require.main===module)console.log(JSON.stringify(inspect()));
module.exports={historicalEvidence,result,inspect,closure};
