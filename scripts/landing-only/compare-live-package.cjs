'use strict';
// Compares deployable site and Hosting config bytes only. The exact predecessor
// must first pass the independently verified GitHub live evidence/manifest gate.
const fs=require('node:fs'),path=require('node:path');
const builder=require('./build.cjs');
function compare(prior, files, hosting) {
  const priorFiles=new Set();
  function walk(dir, base='') {
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      const rel=base+entry.name;
      if(entry.isDirectory()) walk(path.join(dir,entry.name),rel+'/');
      else if(entry.isFile()) priorFiles.add(rel);
      else throw Error('UNSAFE_PREDECESSOR_FILE');
    }
  }
  walk(path.join(prior,'site'));
  const current=new Set(Object.keys(files));
  const changed=[];
  for(const name of new Set([...priorFiles,...current])) {
    if(!priorFiles.has(name)||!current.has(name)||!fs.readFileSync(path.join(prior,'site',name)).equals(files[name])) changed.push('site/'+name);
  }
  if(!fs.readFileSync(path.join(prior,'hosting.json')).equals(Buffer.from(builder.json(hosting)))) changed.push('hosting.json');
  return changed.sort();
}
if(require.main===module){
  if(process.argv.length!==3)throw Error('usage: compare-live-package.cjs VERIFIED_PRIOR_CANDIDATE');
  const changed=compare(process.argv[2],builder.expected(builder.head()),builder.hosting);
  console.log(JSON.stringify({changed:changed.length>0,deployableFilesChanged:changed,releaseAuthorized:false}));
}
module.exports={compare};
