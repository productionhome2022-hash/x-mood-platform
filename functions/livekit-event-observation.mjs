import {createHash,createHmac,timingSafeEqual} from 'node:crypto';

// Source-only LiveKit webhook protocol fixture. No HTTP receiver, key resolver,
// provider API, database or production issuer. Observation never closes a
// canonical call, proves cutoff, refunds quota, or grants authority to join.
export const LIVEKIT_EVENT_PROJECT='p_61phcsqiuog';
export const LIVEKIT_EVENT_ENDPOINT='wss://project-x-mood-platform-q4m1tlxx.livekit.cloud';
export const LIVEKIT_EVENT_FIXTURE_ISSUER='x_mood_livekit_local_webhook_fixture';
const EVENTS=new Set(['room_started','room_finished','participant_joined','participant_left','participant_connection_aborted']);
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const ROOM_SID=/^RM_[A-Za-z0-9]{1,128}$/;
const PARTICIPANT_SID=/^PA_[A-Za-z0-9]{1,128}$/;
const HEX=/^[a-f0-9]{64}$/;
const valid=(s,re)=>typeof s==='string'&&re.test(s);
const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const stamp=x=>Number.isSafeInteger(x)&&x>=0&&x<=Number.MAX_SAFE_INTEGER-1_000_000;
const epochSeconds=x=>stamp(x)&&x<=Math.floor((Number.MAX_SAFE_INTEGER-1_000_000)/1000);
const own=(o,keys)=>obj(o)&&Object.keys(o).every(k=>keys.includes(k));
const deny=()=>{throw Error('LIVEKIT_EVENT_OBSERVATION_DENIED');};
const utf8=new TextDecoder('utf-8',{fatal:true});
const digest=(v)=>createHash('sha256').update(v).digest('hex');
// JSON.parse alone silently accepts repeated keys. Validate strict unique
// object keys after ordinary JSON syntax validation, including escaped names.
// Tokens only inspect strings and punctuation; the JSON parser handles the
// complete grammar. Inputs have already been bounded to at most 32 KiB.
function parseUnique(bytes){
 const text=utf8.decode(bytes),result=JSON.parse(text);
 const tokens=text.match(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\]:,]/g)??[];
 const stack=[];
 for(let i=0;i<tokens.length;i++){
  const v=tokens[i];
  if(v==='{')stack.push(new Set());else if(v==='[')stack.push(null);
  else if(v==='}'||v===']')stack.pop();
  else if(v[0]==='"'&&tokens[i+1]===':'){
   const keys=stack.at(-1),key=JSON.parse(v);if(!(keys instanceof Set)||keys.has(key))deny();keys.add(key);
  }
 }
 return result;
}
function decode(segment){
 if(!valid(segment,/^[A-Za-z0-9_-]+$/)||segment.length>4096)deny();
 const bytes=Buffer.from(segment,'base64url');if(bytes.toString('base64url')!==segment)deny();return bytes;
}
function claimsFor(raw,authorization,key,nowMs){
 if(!Buffer.isBuffer(raw)||raw.length<2||raw.length>32_768||!Buffer.isBuffer(key)||key.length<32||key.length>128||
    typeof authorization!=='string'||authorization.length>8192)deny();
 const token=authorization.startsWith('Bearer ')?authorization.slice(7):authorization;
 const parts=token.split('.');if(parts.length!==3)deny();
 const [head,payload,sig]=parts,signature=decode(sig);
 const expected=createHmac('sha256',key).update(head+'.'+payload,'ascii').digest();
 if(signature.length!==expected.length||!timingSafeEqual(signature,expected))deny();
 let h,c;try{h=parseUnique(decode(head));c=parseUnique(decode(payload));}catch{deny();}
 if(!own(h,['alg','typ'])||h.alg!=='HS256'||h.typ!==undefined&&h.typ!=='JWT'||
    !own(c,['iss','exp','nbf','iat','sha256','sub'])||c.iss!==LIVEKIT_EVENT_FIXTURE_ISSUER||
    c.sub!==undefined&&c.sub!==''||!epochSeconds(c.exp)||!epochSeconds(c.nbf)||c.exp<=c.nbf||c.exp-c.nbf>600||
    c.nbf>Math.floor(nowMs/1000)||c.exp*1000<=nowMs||
    c.iat!==undefined&&(!epochSeconds(c.iat)||c.iat>Math.floor(nowMs/1000)||c.iat<c.nbf)||
    typeof c.sha256!=='string')deny();
 // The official wire claim is canonical base64 SHA-256 of exact raw bytes.
 const actual=createHash('sha256').update(raw).digest('base64');
 if(c.sha256!==actual)deny();
}
function bindingValid(b,n){
 return own(b,['projectId','endpoint','roomId','roomSid','scope','roomIssuanceFenced','participants','acceptedAtMs','observedAtMs','validUntilMs','lastEventAtSeconds','seenEventDigests'])&&
 b.projectId===LIVEKIT_EVENT_PROJECT&&b.endpoint===LIVEKIT_EVENT_ENDPOINT&&valid(b.roomId,UUID)&&valid(b.roomSid,ROOM_SID)&&
 ['direct','room'].includes(b.scope)&&typeof b.roomIssuanceFenced==='boolean'&&Array.isArray(b.participants)&&b.participants.length>=2&&b.participants.length<=(b.scope==='direct'?2:5)&&
 b.participants.every(x=>own(x,['identity','participantSid','issuanceFenced'])&&typeof x.issuanceFenced==='boolean'&&valid(x.identity,UUID)&&x.identity!==b.roomId&&valid(x.participantSid,PARTICIPANT_SID))&&
 new Set(b.participants.map(x=>x.identity)).size===b.participants.length&&new Set(b.participants.map(x=>x.participantSid)).size===b.participants.length&&
 stamp(b.acceptedAtMs)&&stamp(b.observedAtMs)&&b.acceptedAtMs<=b.observedAtMs&&b.observedAtMs<=n&&n-b.observedAtMs<=30_000&&
 stamp(b.validUntilMs)&&b.validUntilMs>n&&stamp(b.lastEventAtSeconds)&&b.lastEventAtSeconds<=Math.floor(n/1000)&&
 Array.isArray(b.seenEventDigests)&&b.seenEventDigests.length<256&&b.seenEventDigests.every(x=>valid(x,HEX))&&
 new Set(b.seenEventDigests).size===b.seenEventDigests.length;
}
function eventSeconds(v){
 if(typeof v==='string'&&/^(0|[1-9][0-9]{0,11})$/.test(v))v=Number(v);
 return epochSeconds(v)?v:null;
}
/** Local fixture only, requiring an already source-verified current server
 * binding. The caller must commit deduplication and any later observation in
 * a single trusted transaction; no persistence or live proof supplied here.
 * Unknown participant identities are never retained in output. */
export function inspectIsolatedLiveKitEvent(args){
 if(!args||args.mode!=='isolated_test'||args.contentType!=='application/webhook+json'||!stamp(args.nowMs)||!bindingValid(args.binding,args.nowMs))deny();
 const {authorization,fixtureSigningKey: key,nowMs:n,binding:b}=args;
 if(!Buffer.isBuffer(args.raw)||args.raw.length<2||args.raw.length>32_768)deny();
 const raw=Buffer.from(args.raw); // snapshot exact bytes once before hashing/parsing
 claimsFor(raw,authorization,key,n);
 let e;try{e=parseUnique(raw);}catch{deny();}
 if(!own(e,['event','id','createdAt','room','participant','numDropped'])||!EVENTS.has(e.event)||!valid(e.id,UUID)||!obj(e.room)||
    e.room.name!==b.roomId||e.room.sid!==b.roomSid)deny();
 const t=eventSeconds(e.createdAt);
 if(t===null||t>Math.floor(n/1000)||n-t*1000>60_000||t<Math.floor(b.acceptedAtMs/1000)||t<b.lastEventAtSeconds)deny();
 const eventDigest=digest('XMOOD-LIVEKIT-EVENT-v1\0'+LIVEKIT_EVENT_PROJECT+'\0'+e.id);
 if(b.seenEventDigests.includes(eventDigest))deny();
 if(e.numDropped!==undefined&&(!Number.isSafeInteger(e.numDropped)||e.numDropped<0))deny();
 const participantEvent=e.event.startsWith('participant_');let participantIdentity=null,participantSid=null,hint='bounded-room-observation';
 if(participantEvent){
  if(!obj(e.participant)||typeof e.participant.identity!=='string'||!e.participant.identity.length||e.participant.identity.length>128||!valid(e.participant.sid,PARTICIPANT_SID))deny();
  const p=b.participants.find(x=>x.identity===e.participant.identity);
  if(!p)hint='unexpected-participant-attention';
  else if(p.participantSid!==e.participant.sid)hint='participant-session-changed-attention';
  else{participantIdentity=p.identity;participantSid=p.participantSid;hint='exact-participant-observation';}
  if(p&&e.event==='participant_joined'&&(p.issuanceFenced||b.roomIssuanceFenced))hint='post-fence-join-attention';
 }else if(e.participant!==undefined)deny();
 if(e.event==='room_started'&&b.roomIssuanceFenced)hint='post-fence-room-attention';
 const deliveryGap=e.numDropped>0;
 // Same-second event order is ambiguous: do not infer a state transition.
 if(!hint.endsWith('attention')&&deliveryGap)hint='delivery-gap-attention';
 if(!hint.endsWith('attention')&&t===b.lastEventAtSeconds)hint='same-second-order-attention';
 // Neither a leave nor room_finished event verifies no new join, refreshed
 // token rejection, no hidden media or current physical provider absence.
 return Object.freeze({scope:'ISOLATED_LIVEKIT_EVENT_OBSERVATION_ONLY',event:e.event,eventDigest,providerCreatedAtSeconds:t,
  observedAtMs:n,projectId:b.projectId,roomId:b.roomId,roomSid:b.roomSid,participantIdentity,participantSid,hint,deliveryGap,
  independentClosureConfirmed:false,quotaReleaseAuthorized:false,platformAuthorityChanged:false,liveAuthorized:false});
}
