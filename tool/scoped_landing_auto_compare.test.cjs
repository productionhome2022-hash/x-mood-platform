'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict'),{test}=require('node:test');
const {execFileSync}=require('node:child_process');
const builder=require('../scripts/landing-only/build.cjs');
const {compare}=require('../scripts/landing-only/compare-live-package.cjs');
test('redeploy no-op ignores source SHA metadata and detects actual changed/added/deleted files or headers',()=>{
  const prior=fs.mkdtempSync(path.join(os.tmpdir(),'landing-compare-fixture-'));
  try{
    fs.mkdirSync(path.join(prior,'site'));
    fs.writeFileSync(path.join(prior,'site/index.html'),'old');
    fs.writeFileSync(path.join(prior,'scope.json'),'metadata does not affect public bytes');
    fs.writeFileSync(path.join(prior,'hosting.json'),builder.json(builder.hosting));
    const unchanged={'index.html':Buffer.from('old')};
    assert.deepEqual(compare(prior,unchanged,builder.hosting),[]);
    assert.deepEqual(compare(prior,{'index.html':Buffer.from('new')},builder.hosting),['site/index.html']);
    assert.deepEqual(compare(prior,{'404.html':Buffer.from('new')},builder.hosting),['site/404.html','site/index.html']);
    assert.deepEqual(compare(prior,unchanged,{hosting:{public:'site'}}),['hosting.json']);
  }finally{fs.rmSync(prior,{recursive:true,force:true});}
});
test('exact current mapping differs from previous recorded live source only in actual landing JS',()=>{
  const prior='73a19467a1d58d8fab46dc57e53c2e2ab63f1448';
  const reviewed='ff2691382331a248fd84fafe1842252ecb9dd821';
  const reviewedBuilder=execFileSync('git',['show',reviewed+':scripts/landing-only/build.cjs'],{encoding:'utf8'});
  const mappingSource=reviewedBuilder.slice(reviewedBuilder.indexOf('const mapping=Object.freeze({'),reviewedBuilder.indexOf('const csp='));
  const reviewedMapping=Object.fromEntries([...mappingSource.matchAll(/'([^']+)':'([^']+)'/g)].map(([,dest,source])=>[dest,source]));
  assert.equal(Object.keys(reviewedMapping).length,15);
  const changes=Object.entries(reviewedMapping).filter(([,source])=>{
    const old=execFileSync('git',['show',prior+':'+source],{maxBuffer:24*1024*1024});
    const now=execFileSync('git',['show',reviewed+':'+source],{maxBuffer:24*1024*1024});
    return !old.equals(now);
  }).map(([dest])=>dest);
  assert.deepEqual(changes,['landing.js']);

});
