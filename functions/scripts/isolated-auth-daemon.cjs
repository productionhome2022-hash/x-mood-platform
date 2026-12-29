"use strict";
// No Firebase imports until this daemon itself has re-proved local isolation.
const fs=require('node:fs'),os=require('node:os');
function blocked(){console.error('ISOLATED_AUTH_DAEMON_BLOCKED');process.exit(78);}
process.on('uncaughtException',blocked);process.on('unhandledRejection',blocked);
const [net,mnt,pid,uid]=process.argv.slice(2);
if(process.argv.length!==6||![net,mnt,pid,uid].every(x=>/^[1-9]\d*$/.test(x||''))||String(process.getuid())!==uid||process.getuid()===0)blocked();
for(const [name,outer] of [['net',net],['mnt',mnt],['pid',pid]]) {
 const actual=fs.readlinkSync('/proc/self/ns/'+name).match(/^\w+:\[(\d+)\]$/)?.[1];
 if(!actual||actual===outer)blocked();
}
const status=fs.readFileSync('/proc/self/status','utf8');
for(const field of ['CapInh','CapPrm','CapEff','CapBnd','CapAmb'])if(!new RegExp('^'+field+':\\s+0+$','m').test(status))blocked();
if(!/^NoNewPrivs:\s+1$/m.test(status)||Object.keys(process.env).sort().join(',')!=='HOME,LC_ALL,PATH'||process.env.HOME!=='/home/sandbox'||process.env.PATH!=='/usr/sbin:/usr/bin'||process.env.LC_ALL!=='C')blocked();
for(const dir of ['/workspace','/github','/home/runner','/var','/opt','/usr/local','/root/.config','/home/sandbox/.config','/etc/gcloud','/run/docker.sock'])if(fs.existsSync(dir))blocked();
const mounts=fs.readFileSync('/proc/self/mountinfo','utf8').split('\n').map(x=>x.split(' '));
for(const dir of ['/','/tmp','/run','/home','/root','/work','/input','/runtime','/etc','/dev'])if(!mounts.some(x=>x[4]===dir&&x[x.indexOf('-')+1]==='tmpfs'))blocked();
for(const dir of ['/runtime/node','/work/functions/node_modules','/work/functions/scripts/isolated-auth-daemon.cjs'])if(!mounts.some(x=>x[4]===dir&&x[5].split(',').includes('ro')))blocked();
if(Object.keys(os.networkInterfaces()).join(',')!=='lo'||!os.networkInterfaces().lo?.some(x=>x.address==='127.0.0.1'))blocked();
if(fs.readFileSync('/proc/net/route','utf8').split('\n').slice(1).filter(Boolean).some(x=>{const [iface,dest,gw]=x.trim().split(/\s+/);return iface!=='lo'||dest==='00000000'||gw!=='00000000';}))blocked();
if(fs.readFileSync('/proc/net/ipv6_route','utf8').split('\n').filter(Boolean).some(x=>x.trim().split(/\s+/).at(-1)!=='lo'))blocked();
const {AuthEmulator,SingleProjectMode}=require('firebase-tools/lib/emulator/auth');
const emulator=new AuthEmulator({projectId:'mawda-app-2026',host:'127.0.0.1',port:9099,singleProjectMode:SingleProjectMode.ERROR});
// No CLI login, data import/export, telemetry command or other emulator.
emulator.start().catch(blocked);
