'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {head,expected,hosting,json,receipt,manifest}=require('./build.cjs');
function list(root,rel=''){return fs.readdirSync(path.join(root,rel)).flatMap(name=>{const p=path.join(rel,name),s=fs.lstatSync(path.join(root,p));if(s.isSymbolicLink()||(!s.isDirectory()&&!s.isFile()))throw Error('UNSAFE_ARTIFACT_NODE:'+p);return s.isDirectory()?list(root,p):[p];}).sort();}
function verify(out){if(!path.isAbsolute(out)||!fs.lstatSync(out).isDirectory())throw Error('UNSAFE_OUTPUT');assert.deepEqual(fs.readdirSync(out).sort(),['artifact.sha256','hosting.json','scope.json','site']);const sha=head(),files=expected(sha);assert.deepEqual(list(path.join(out,'site')),Object.keys(files).sort());for(const [f,b] of Object.entries(files))assert.ok(fs.readFileSync(path.join(out,'site',f)).equals(b),'EXACT_ARTIFACT_MISMATCH:'+f);for(const [f,v]of Object.entries({'hosting.json':json(hosting),'scope.json':json(receipt(sha,files)),'artifact.sha256':manifest(sha,files)})){const p=path.join(out,f);assert.ok(fs.lstatSync(p).isFile()&&fs.readFileSync(p,'utf8')===v,'EXACT_METADATA_MISMATCH:'+f);}return receipt(sha,files);}
if(require.main===module){if(process.argv.length!==3)throw Error('usage: verify.cjs ABSOLUTE_OUT');console.log(json(verify(process.argv[2])));}
module.exports={verify};
