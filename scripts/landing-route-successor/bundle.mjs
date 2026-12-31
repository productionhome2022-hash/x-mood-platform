import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const require=createRequire(path.join(root,'scripts/landing-authority/package.json'));
const {build}=require('esbuild');
if(!process.argv[2])throw Error('MISSING_BUNDLE_PATH');
await build({entryPoints:[path.join(root,'scripts/profile-sovereign-navigation/client.mjs')],
 outfile:path.resolve(process.argv[2]),bundle:true,platform:'browser',format:'iife',minify:true,
 legalComments:'eof',nodePaths:[path.join(root,'scripts/landing-authority/node_modules')]});
