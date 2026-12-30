'use strict';
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict'),{test}=require('node:test');
const b=require('../scripts/landing-only/build.cjs');
const h=require('../scripts/landing-only/historical-package-noop.cjs');
const record=JSON.parse(fs.readFileSync('scripts/landing-only/verified-provider-state.json'));
const current='a'.repeat(40);
const clone=()=>{const r=JSON.parse(JSON.stringify(record));r.newSiteState='SCOPED_LANDING_LIVE_VERIFIED';delete r.scopedCompositeLiveReleaseEvidence;return r;};
const fixture=(row=clone(), overrides={})=>h.result(current,()=>row,
  overrides.ancestor||(()=>true),overrides.blob||(()=>'100644:'+'b'.repeat(40)),
  overrides.files||(()=>({})),overrides.manifest||(()=>row.scopedLiveReleaseEvidence.manifestSha256));
const requires=value=>assert.deepEqual(value,{status:'REQUIRES_ACTUAL_PREDECESSOR_CHECK',releaseAuthorized:false});
test('active composite cannot inherit stale standalone historical no-op evidence',()=>{requires(fixture(record));const r=clone();r.scopedCompositeLiveReleaseEvidence=record.scopedCompositeLiveReleaseEvidence;requires(fixture(r));});
test('historical identical proof is no candidate only, even after expiry; no live claim',()=>{
  const row=clone();
  row.observedAtUtc='2020-01-01T00:00:00Z'; row.siteStateObservedAtUtc='2020-01-01T00:00:00Z';
  const out=fixture(row);
  assert.equal(out.status,'NO_CANDIDATE_HISTORICAL_PACKAGE_UNCHANGED');
  assert.equal(out.currentProviderState,'NOT_CHECKED');
  assert.equal(out.currentLiveState,'NOT_CHECKED');
  assert.equal(out.releaseAuthorized,false);
});
test('build, mapping, config, file mode and deployable byte changes need actual predecessor',()=>{
  for(const name of ['scripts/landing-only/build.cjs','scripts/landing-only/verify.cjs','.firebaserc',
    'scripts/landing-only/verified-visual-acceptance.json','scripts/landing-only/landing.js','web/manifest.json',
    'assets/X-MOOD-PLATFORM-official-transparent.png',
    'assets/X-MOOD-PLATFORM-official-horizontal-wordmark.png',
    'scripts/landing-only/brand/derivatives.json','scripts/landing-only/brand/logo.png',
    'scripts/landing-only/brand/wordmark.png']){
    assert.ok(h.closure.includes(name));
    requires(fixture(clone(),{blob:(source,file)=>source===current && file===name?'100644:'+'c'.repeat(40):'100644:'+'b'.repeat(40)}));
  }
  requires(fixture(clone(),{blob:(source)=>source===current?'100755:'+'b'.repeat(40):'100644:'+'b'.repeat(40)}));
  requires(fixture(clone(),{manifest:()=>'0'.repeat(64)}));
});
test('missing history or malformed historical identity cannot cause early no-op',()=>{
  for(const mutate of [
    r=>delete r.scopedLiveReleaseEvidence.sourceSha,
    r=>r.scopedLiveReleaseEvidence.sourceSha=current,
    r=>r.scopedLiveReleaseEvidence.manifestSha256='PASS',
    r=>r.scopedLiveReleaseEvidence.hostingReleaseIdentity.channel='projects/legacy/channels/live',
    r=>r.scopedLiveReleaseEvidence.hostingReleaseIdentity.release+='bad',
    r=>r.scopedLiveReleaseEvidence.hostingReleaseIdentity.version='projects/mawda-app-2026/sites/legacy/versions/abc',
    r=>r.projectNumber='999',r=>r.siteId='legacy',
    r=>r.newSiteState='RESERVED_NO_RELEASE_VERIFIED',
    r=>r.scopeDecisionEvidenceSha256='0'.repeat(64),
  ]) {const row=clone();mutate(row);requires(fixture(row));}
  requires(fixture(clone(),{ancestor:()=>false}));
  requires(fixture(clone(),{ancestor:()=>{throw Error('missing SHA');}}));
  requires(fixture(clone(),{blob:()=>null}));
  requires(fixture(clone(),{files:()=>{throw Error('modified local file');}}));
});
test('reviewed live source manifest reproduces from literal historical Git bytes, current changed source cannot skip',()=>{
  const prior='73a19467a1d58d8fab46dc57e53c2e2ab63f1448';
  const reviewed='ff2691382331a248fd84fafe1842252ecb9dd821';
  const priorBuild=execFileSync('git',['show',prior+':scripts/landing-only/build.cjs'],{encoding:'utf8'});
  const reviewedBuild=execFileSync('git',['show',reviewed+':scripts/landing-only/build.cjs'],{encoding:'utf8'});
  assert.equal(priorBuild,reviewedBuild);
  // Real comparison is pinned to exactly reviewed source pair, not future provider record.
  const sourceMapping=priorBuild.slice(priorBuild.indexOf('const mapping=Object.freeze({'),priorBuild.indexOf('const csp='));
  const mapping=Object.fromEntries([...sourceMapping.matchAll(/'([^']+)':'([^']+)'/g)].map(([,dest,src])=>[dest,src]));
  const files=Object.fromEntries(Object.entries(mapping).map(([dest,src])=>[dest,execFileSync('git',['show',prior+':'+src],{maxBuffer:24*1024*1024})]));
  // Historical generator is identical to reviewed base; current generator can
  // evolve, so use SHA-reproduction check when identical to the fixed base.
  if(fs.readFileSync('scripts/landing-only/build.cjs','utf8')===priorBuild)
    assert.equal(b.sha256(b.manifest(prior,files)),'42d75826e491985019d678dd0ee0eb9502887b80d85ceaec8383397653c68d7f');
  const old=execFileSync('git',['show',prior+':scripts/landing-only/landing.js']);
  const revised=execFileSync('git',['show',reviewed+':scripts/landing-only/landing.js']);
  assert.notDeepEqual(old,revised);
});
test('automation checks historic no-candidate before expiring actual API evidence and never generates release artifact for a no-op',()=>{
  const source=fs.readFileSync('.github/workflows/scoped-landing-build.yml','utf8');
  assert.ok(source.indexOf('historical-package-noop.cjs')<source.indexOf('scoped-landing-verified-predecessor.sh'));
  assert.match(source,/test "\$historical_status" = REQUIRES_ACTUAL_PREDECESSOR_CHECK\s+bash scripts\/scoped-landing-verified-predecessor.sh/);
  assert.match(source,/CURRENT_LIVE_STATE_NOT_CHECKED/);
  assert.match(source,/candidate_required=false/);
  assert.match(source,/if: needs\.build\.outputs\.candidate_required == 'true'/);
});
test('actual synthetic Git repo proves unchanged historical package and fails on mapping/config change and missing source',()=>{
  const os=require('node:os'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xmood-historical-noop-'));
  const git=(...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8'});
  const write=(file,raw)=>{const target=path.join(dir,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,raw);};
  const commit=message=>{git('add','.');git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm',message);return git('rev-parse','HEAD').trim();};
  const inspect=()=>JSON.parse(execFileSync(process.execPath,[path.join(dir,'scripts/landing-only/historical-package-noop.cjs')],{encoding:'utf8'}));
  try{
    git('init','-q');
    // Actual historical source blobs, no provider access, synthetic repo SHAs.
    const live='73a19467a1d58d8fab46dc57e53c2e2ab63f1448';
    const oldBuild=execFileSync('git',['show',live+':scripts/landing-only/build.cjs'],{encoding:'utf8'});
    const mappingSource=oldBuild.slice(oldBuild.indexOf('const mapping=Object.freeze({'),oldBuild.indexOf('const csp='));
    const mapping=Object.fromEntries([...mappingSource.matchAll(/'([^']+)':'([^']+)'/g)].map(([,dest,src])=>[dest,src]));
    const staticClosure=['scripts/landing-only/build.cjs','scripts/landing-only/verify.cjs','tool/landing_only.test.cjs','scripts/landing-only/verified-visual-acceptance.json','.firebaserc'];
    for(const file of [...staticClosure,...Object.values(mapping)])
      write(file,execFileSync('git',['show',live+':'+file],{maxBuffer:24*1024*1024}));
    const prior=commit('synthetic historical package');
    const historicalBuilder=require(path.join(dir,'scripts/landing-only/build.cjs'));
    const manifest=historicalBuilder.sha256(historicalBuilder.manifest(prior,historicalBuilder.expected(prior)));
    const evidence=clone();
    evidence.scopedLiveReleaseEvidence.sourceSha=prior;
    evidence.scopedLiveReleaseEvidence.manifestSha256=manifest;
    evidence.observedAtUtc='2020-01-01T00:00:00Z';evidence.siteStateObservedAtUtc='2020-01-01T00:00:00Z';
    write('scripts/landing-only/verified-provider-state.json',JSON.stringify(evidence));
    write('scripts/landing-only/historical-package-noop.cjs',fs.readFileSync('scripts/landing-only/historical-package-noop.cjs'));
    write('unrelated.txt','unrelated source change');
    commit('synthetic unrelated commit');
    assert.equal(inspect().status,'NO_CANDIDATE_HISTORICAL_PACKAGE_UNCHANGED');
    write('scripts/landing-only/build.cjs',oldBuild+'\n// packaging code changed\n');
    commit('synthetic build code change');
    requires(inspect());
    write('scripts/landing-only/build.cjs',oldBuild);
    evidence.scopedLiveReleaseEvidence.sourceSha='f'.repeat(40);
    write('scripts/landing-only/verified-provider-state.json',JSON.stringify(evidence));
    commit('synthetic missing prior SHA');
    requires(inspect());
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
