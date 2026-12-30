import { createHash, randomUUID } from 'node:crypto';

// Local candidate. No default provider network, credentials, or public endpoint.
const BUCKET = 'x-mood-platform-media';
export const RESOURCES = Object.freeze({
  supabase: Object.freeze({ account: 'egrtunjiqjleliskeulp', project: 'wlhgbskmmrqlhcksomwm', endpoint: 'https://wlhgbskmmrqlhcksomwm.supabase.co/storage/v1', region: 'eu-west-1', bucket: BUCKET, storageLimit: 1_000_000_000, uncachedLimit: 5_000_000_000 }),
  tigris: Object.freeze({ account: 'to_058e37935f25c36c58ab8b048b746d2e', project: 'to_058e37935f25c36c58ab8b048b746d2e', endpoint: 'https://t3.storage.dev', region: 'ams', bucket: BUCKET, storageLimit: 5_000_000_000, classALimit: 10_000, classBLimit: 100_000 }),
});
const MAX = 6_000_000;
const MIN = 60_000;
const PREFIX = 'xmood/private/v1/*';
const TIGRIS_POLICY = '2b42d123-54e3-458c-8f5b-c850e5b133f4';
const TIGRIS_ACTIONS = ['s3:DeleteObject','s3:GetObject','s3:PutObject'];
const nonnegative = x => Number.isSafeInteger(x) && x >= 0;
const quotaFields = provider => provider==='tigris'
  ? ['storageBytes','classA','classB'] : ['storageBytes','uncachedBytes'];
const quotaCaps = r => ({storageBytes:r.storageCap,uncachedBytes:r.egressCap,classA:r.classACap,classB:r.classBCap});
const exactActions=(items,expected)=>Array.isArray(items)&&items.length===expected.length&&
  [...items].sort().every((value,i)=>value===expected[i]);
// A bounded conservative transaction calculation: never net current account
// usage against local reserved totals, never credit deletion or failed attempts.
// Any overlap double counts deliberately. Persist reservations by account/cycle;
// carry unresolved storage/cleanup obligations into a new provider cycle.
export function planQuotaReservation(resource, previousReserved, budget) {
  const fields=quotaFields(resource.provider), caps=quotaCaps(resource), total={};
  if(!previousReserved||!budget||!resource.usage)fail();
  for(const key of fields) {
    const current=resource.usage[key], prior=previousReserved[key], requested=budget[key];
    if(![current,prior,requested].every(nonnegative)||!int(caps[key]))fail();
    const next=prior+requested;
    if(!nonnegative(next)||!nonnegative(current+next)||current+next>=caps[key])fail();
    total[key]=next;
  }
  return Object.freeze(total);
}
const COMMON_FINANCIAL_FIELDS=['account','provider','type','noOverage','noDebt','evidenceRef','checkedAt'];
const SUPABASE_FINANCIAL_FIELDS=['plan','spendCapEnabled','providerPolicyProOnlySpendCapControlVerified','freePlanRestrictionPolicyVerified','noPaymentMethod','noPendingInvoices','noPaidAddons',
  'automaticUpgradeDisabled','providerPolicyNoBilledOverage','billingReadbackVerified','billingReadbackRef',
  'billingReadbackMethod','providerPolicyUrl','internalHardStopVerified','internalHardStopRef'];
const SUPABASE_USAGE_FIELDS=['reportedAt','reportedStorageAverageBytes','liveStorageUpperBoundBytes',
  'reportedUncachedBytes','reportedCachedBytes','unobservedUncachedUpperBoundBytes','unobservedCachedUpperBoundBytes','cachedBytesUpperBound','maximumReportingLagMs',
  'gapCoverageVerified','liveInventoryEvidenceRef','gapEvidenceRef','providerUsageReadbackRef'];
export function storageFinancialEvidenceFields(provider) {
  return provider==='supabase'?[...COMMON_FINANCIAL_FIELDS,...SUPABASE_FINANCIAL_FIELDS]:[...COMMON_FINANCIAL_FIELDS];
}
export function storageAdditionalUsageFields(provider) {
  return provider==='supabase'?[...SUPABASE_USAGE_FIELDS]:[];
}
export function verifyFinancialEvidence(r, now, cleanup=false) {
  const p=r.noChargeProof;
  // Free labels, zero spend, screenshots and no card do not establish hard
  // financial protection. Tigris still requires actual provider enforcement.
  if(!p||p.account!==r.account||p.provider!==r.provider||
     p.noOverage!==true||p.noDebt!==true||
     !id(p.evidenceRef)||!int(p.checkedAt)||p.checkedAt>now||now-p.checkedAt>15*MIN)fail();
  if(r.provider==='tigris') {
    if(p.type!=='provider-enforced-hard-stop')fail();
    return;
  }
  if(r.provider!=='supabase'||p.type!=='supabase-free-no-billed-overage'||
    p.plan!=='Free'||p.spendCapEnabled!==true||p.providerPolicyProOnlySpendCapControlVerified!==true||
    p.freePlanRestrictionPolicyVerified!==true||p.noPaymentMethod!==true||
    p.noPendingInvoices!==true||p.noPaidAddons!==true||p.automaticUpgradeDisabled!==true||
    p.providerPolicyNoBilledOverage!==true||p.billingReadbackVerified!==true||
    p.billingReadbackMethod!=='authenticated-provider-account-readback'||
    p.providerPolicyUrl!=='https://supabase.com/docs/guides/platform/cost-control'||
    p.internalHardStopVerified!==true||!id(p.internalHardStopRef)||!id(p.billingReadbackRef))fail();
  // The actual Free account dashboard displays spend cap enabled. Official
  // documentation limits the configurable Spend Cap feature to Pro and
  // confirms Free no billed overage. Verify both observations without
  // assuming a paid-plan toggle exists or granting any upgrade. This is
  // financial no-charge, not instantaneous
  // physical limits. Storage usage is a billing-period average; egress is
  // account-wide and may lag. Require independently verified conservative
  // upper bounds, including the reporting gap, before using durable caps.
  const u=r.usage;
  if(!u||!int(u.reportedAt)||u.reportedAt>now||u.reportedAt<u.cycleStart||
    !int(u.maximumReportingLagMs)||u.maximumReportingLagMs>60*MIN||
    now-u.reportedAt>u.maximumReportingLagMs||u.reportedAt>u.checkedAt||
    !['reportedStorageAverageBytes','liveStorageUpperBoundBytes','reportedUncachedBytes',
      'reportedCachedBytes','unobservedUncachedUpperBoundBytes','unobservedCachedUpperBoundBytes','cachedBytesUpperBound'].every(k=>nonnegative(u[k]))||
    !nonnegative(u.storageBytes)||!nonnegative(u.uncachedBytes)||
    u.storageBytes<Math.max(u.reportedStorageAverageBytes,u.liveStorageUpperBoundBytes)||
    !nonnegative(u.reportedUncachedBytes+u.unobservedUncachedUpperBoundBytes)||
    u.uncachedBytes<u.reportedUncachedBytes+u.unobservedUncachedUpperBoundBytes||
    !nonnegative(u.reportedCachedBytes+u.unobservedCachedUpperBoundBytes)||
    u.cachedBytesUpperBound<u.reportedCachedBytes+u.unobservedCachedUpperBoundBytes||
    (!cleanup&&u.cachedBytesUpperBound>=5_000_000_000)||
    u.gapCoverageVerified!==true||!id(u.liveInventoryEvidenceRef)||
    !id(u.gapEvidenceRef)||!id(u.providerUsageReadbackRef))fail();
}
function verifyTigrisPolicy(r,now) {
  const p=r.objectPolicy, v=r.absencePolicy;
  // Registration-only policy is currently unbound. The real ID is a pin, not
  // evidence that binding, key, scoped absence/list or extra permissions exist.
  if(!p||p.id!==TIGRIS_POLICY||p.account!==r.account||p.bucket!==r.bucket||
    p.prefix!==PREFIX||!exactActions(p.actions,TIGRIS_ACTIONS)||p.bound!==true||
    p.noAdditionalGrants!==true||!id(p.principalRef)||!id(p.evidenceRef)||
    !int(p.checkedAt)||p.checkedAt>now||now-p.checkedAt>15*MIN)fail();
  if(!v||v.account!==r.account||v.bucket!==r.bucket||v.prefix!==PREFIX||
    v.action!=='s3:ListBucket'||v.bound!==true||v.prefixRestricted!==true||
    v.noAdditionalGrants!==true||!id(v.principalRef)||v.principalRef===p.principalRef||
    !id(v.evidenceRef)||!int(v.checkedAt)||v.checkedAt>now||now-v.checkedAt>15*MIN)fail();
}
function verifyQuotaReadback(r,now) {
  const u=r.usage;
  if(!u||u.account!==r.account||u.provider!==r.provider||!id(u.cycleRef)||
    !int(u.cycleStart)||!int(u.cycleEnd)||u.cycleStart>now||u.cycleEnd<=now||
    u.cycleEnd-u.cycleStart>32*24*60*MIN||!id(u.evidenceRef)||!int(u.checkedAt)||
    u.checkedAt<u.cycleStart||u.checkedAt>now||now-u.checkedAt>15*MIN||
    u.accountWide!==true||quotaFields(r.provider).some(k=>!nonnegative(u[k])))fail();
}
function uploadBudget(bytes) { return Object.freeze({storageBytes:bytes,uncachedBytes:bytes*4,classA:4,classB:6,scanBytes:bytes,cleanupReserved:true}); }
function readBudget(bytes) { return Object.freeze({storageBytes:0,uncachedBytes:bytes,classA:0,classB:1}); }
function cleanupBudget(bytes) { return Object.freeze({storageBytes:0,uncachedBytes:bytes,classA:1,classB:2}); }
function requireReceipt(r,t,receipt,budget,operation,operationId,now) {
  const fields=quotaFields(r.provider), caps=quotaCaps(r);
  if(!receipt||receipt.provider!==r.provider||receipt.account!==r.account||
    receipt.cycleRef!==r.usage.cycleRef||receipt.usageEvidenceRef!==r.usage.evidenceRef||
    receipt.objectId!==t.objectId||receipt.operation!==operation||receipt.operationId!==operationId||
    receipt.atomic!==true||receipt.durable!==true||receipt.replay!==false||
    !id(receipt.reservationRef)||!id(receipt.ledgerRevision)||!int(receipt.checkedAt)||
    receipt.checkedAt>now||now-receipt.checkedAt>15*MIN||
    !receipt.budget||fields.some(k=>receipt.budget[k]!==budget[k])||
    !receipt.prior||!receipt.total)fail();
  if(operation==='upload') {
    if(receipt.cleanupReserved!==true||!id(receipt.cleanupAllocationRef)||
      !receipt.cleanupAllocation||fields.some(k=>receipt.cleanupAllocation[k]!==cleanupBudget(t.bytes)[k]))fail();
  }
  if(operation!=='cleanup') {
    const total=planQuotaReservation(r,receipt.prior,budget);
    if(fields.some(k=>receipt.total[k]!==total[k]))fail();
    return;
  }
  // Cleanup spends a subset of the original upload reservation, not a second
  // account reservation. Require immutable original receipt and exact held
  // allocation CAS consumption. An old billing cycle must first be durably
  // carried into the current cycle by the authoritative ledger.
  const u=t.uploadReceipt;
  if(!u||u.provider!==r.provider||u.account!==r.account||u.objectId!==t.objectId||
    u.operation!=='upload'||u.operationId!==t.operationId||u.atomic!==true||u.durable!==true||u.replay!==false||
    !id(u.ledgerRevision)||!int(u.checkedAt)||u.checkedAt>now||!u.budget||!u.total||
    fields.some(k=>u.budget[k]!==uploadBudget(t.bytes)[k]||!nonnegative(u.total[k]))||
    u.cleanupReserved!==true||!id(u.reservationRef)||!id(u.cleanupAllocationRef)||
    !id(u.cycleRef)||!u.cleanupAllocation||fields.some(k=>u.cleanupAllocation[k]!==budget[k])||
    receipt.cleanupReserveConsumed!==true||receipt.originReservationRef!==u.reservationRef||
    receipt.originCycleRef!==u.cycleRef||receipt.originAllocationRef!==u.cleanupAllocationRef)fail();
  let activeRef=u.cleanupAllocationRef;
  if(u.cycleRef!==r.usage.cycleRef) {
    const c=receipt.rollover;
    if(!c||c.provider!==r.provider||c.account!==r.account||c.objectId!==t.objectId||
      c.originReservationRef!==u.reservationRef||c.originAllocationRef!==u.cleanupAllocationRef||
      c.fromCycleRef!==u.cycleRef||c.toCycleRef!==r.usage.cycleRef||
      c.atomic!==true||c.durable!==true||c.preallocated!==true||c.replay!==false||
      !id(c.allocationRef)||c.allocationRef===u.cleanupAllocationRef||
      !id(c.ledgerRevision)||!int(c.checkedAt)||c.checkedAt<r.usage.cycleStart||
      c.checkedAt>now||!c.budget||fields.some(k=>c.budget[k]!==budget[k]))fail();
    activeRef=c.allocationRef;
  } else if(receipt.rollover!==undefined)fail();
  if(receipt.consumedAllocationRef!==activeRef||!receipt.heldBefore||!receipt.heldAfter||
    receipt.reservationRef===u.reservationRef||receipt.ledgerRevision===u.ledgerRevision)fail();
  for(const key of fields) {
    // All held operations still count toward cumulative account reservations;
    // only the remaining cleanup earmark changes from exact budget to zero.
    const before=receipt.prior[key],after=receipt.total[key];
    const current=r.usage[key],amount=budget[key];
    if(![before,after,current,amount].every(nonnegative)||before<amount||after!==before||
      receipt.heldBefore[key]!==amount||receipt.heldAfter[key]!==0||
      (u.cycleRef===r.usage.cycleRef&&before<u.total[key])||
      // Deletion adds no storage. Check positive actual billed request/egress
      // units against the provider cap without charging the earmark twice.
      (amount>0&&(!nonnegative(current+amount)||current+amount>=caps[key])))fail();
  }
}

const kinds = Object.freeze({
  'profile-image': ['image/jpeg','image/png','image/webp'],
  'room-media': ['image/jpeg','image/png','image/webp'],
  'private-media': ['image/jpeg','image/png','image/webp'],
  'story-media': ['image/jpeg','image/png','image/webp'],
  'ad-creative': ['image/jpeg','image/png','image/webp'],
  'recorded-voice': ['audio/webm','audio/ogg'],
  'recorded-video': ['video/mp4','video/webm'],
});
const fail = () => { throw new Error('PRIVATE_STORAGE_UNAVAILABLE'); };
const id = x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(x);
const objectId = x => typeof x === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const int = x => Number.isSafeInteger(x) && x > 0;
const digest = x => createHash('sha256').update(x).digest('hex');
const isHash = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const keyFor = x => { if (!objectId(x)) fail(); return 'xmood/private/v1/' + x; };
const matches = (a,b,fields) => fields.every(k => a?.[k] === b?.[k]);
const attested = ['private','versioningOff','noSnapshots','noSoftDelete','noReplication','noDerivedCopies','noPublicAccess','noClientCredentials','noPublicLinks','exclusiveWriteAccess','noCache','encryptionVerified','hardNoCharge','retentionVerified','providerDeletionVerified','quotaReadbackVerified','scannerVerified','acceptedRoute'];
function verifyResource(provider, r, now, cleanup=false) {
  const b = RESOURCES[provider];
  if (!b || !r || !matches(r,b,['account','project','endpoint','region','bucket']) ||
      !attested.filter(k=>!cleanup||!['scannerVerified','acceptedRoute'].includes(k)).every(k => r[k] === true) || !id(r.approvalRef) || !id(r.verificationRef) ||
      !int(r.checkedAt) || !int(r.expiresAt) || r.checkedAt > now ||
      r.expiresAt <= now || r.expiresAt-r.checkedAt > 15*MIN ||
      !int(r.maxBytes) || r.maxBytes > MAX || !int(r.storageCap) || r.storageCap > b.storageLimit ||
      r.cardRequired !== false || r.paidAddons !== false || r.debtAllowed !== false) fail();
  if (provider === 'supabase' && (!int(r.egressCap) || r.egressCap > b.uncachedLimit)) fail();
  if (provider === 'tigris' && (!int(r.classACap) || r.classACap > b.classALimit ||
      !int(r.classBCap) || r.classBCap > b.classBLimit)) fail();
  const verified=Object.freeze({...r,provider});
  verifyFinancialEvidence(verified,now,cleanup); verifyQuotaReadback(verified,now);
  if(provider==='tigris')verifyTigrisPolicy(verified,now);
  return verified;
}
async function boundedBody(response, size) {
  if (!response?.body || response.headers.get('content-length') !== String(size)) fail();
  const reader = response.body.getReader(), chunks=[];
  let total=0;
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > size) fail();
      chunks.push(Buffer.from(value));
    }
    if (total !== size) fail();
    return Buffer.concat(chunks,total);
  } finally { await reader.cancel().catch(()=>{}); }
}
async function discard(response) { await response?.body?.cancel().catch(()=>{}); }
function sniff(bytes, mime) {
  const x = Buffer.from(bytes);
  switch(mime) {
    case 'image/jpeg': return x.length >= 4 && x[0]===255 && x[1]===216 && x[2]===255 && x.at(-2)===255 && x.at(-1)===217;
    case 'image/png': return x.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'));
    case 'image/webp': return x.toString('ascii',0,4)==='RIFF' && x.toString('ascii',8,12)==='WEBP';
    case 'audio/webm': case 'video/webm': return x.subarray(0,4).equals(Buffer.from('1a45dfa3','hex'));
    case 'audio/ogg': return x.toString('ascii',0,4)==='OggS';
    case 'video/mp4': return x.toString('ascii',4,8)==='ftyp';
    default: return false;
  }
}
function etag(response) {
  const e=response.headers.get('etag');
  if (typeof e !== 'string' || !/^"[A-Za-z0-9_-]{1,128}"$/.test(e)) fail();
  return e;
}
// Only a private dependency can authenticate provider requests. It must send the
// exact passed Request, add credential/signature headers only, and use redirect:error.
// No caller-controlled URLs, key paths, headers, query params or presigned URLs.
function transport(provider, request, resource, now) {
  const b=RESOURCES[provider];
  const base = provider==='supabase' ? b.endpoint+'/object/' : b.endpoint+'/';
  async function send(operation, t, body) {
    const key=keyFor(t.objectId);
    let path=base+b.bucket+'/'+key;
    let method;
    const headers={'cache-control':'private, no-store, max-age=0','accept-encoding':'identity'};
    if (operation==='put') {
      method=provider==='supabase'?'POST':'PUT';
      headers['content-type']=t.mime;
      headers['content-length']=String(t.bytes);
      if (provider==='supabase') headers['x-upsert']='false';
      else headers['if-none-match']='*';
    } else if (operation==='get' || operation==='head') {
      method=operation==='get'?'GET':'HEAD';
      if (provider==='supabase') path=base+'authenticated/'+b.bucket+'/'+key;
      if (t.generation) headers['if-match']=t.generation;
    } else if (operation==='delete') {
      method='DELETE';
      if (provider==='supabase') {
        // Supabase batch remove via Storage API; one exact key only.
        path=base+b.bucket;
        body=Buffer.from(JSON.stringify({prefixes:[key]}));
        headers['content-type']='application/json';
        headers['content-length']=String(body.length);
      } else headers['if-match']=t.generation;
    } else fail();
    const timeout=Math.min(5000,resource.expiresAt-now(),operation==='delete'?5000:t.deadline-now());
    if (timeout<=0) fail();
    const signal=AbortSignal.timeout(timeout);
    let response;
    try { response=await request({provider,operation,method,url:path,headers,body,redirect:'error',signal,resource}); } catch { fail(); }
    if (!(response instanceof Response) || response.redirected || (response.url && response.url!==path)) { await discard(response); fail(); }
    return response;
  }
  async function getExact(t) {
    const response=await send('get',t);
    try {
      if(response.status!==200 || response.headers.get('content-type')!==t.mime ||
          response.headers.get('cache-control')?.includes('no-store')!==true) fail();
      const generation=etag(response);
      if(t.generation && t.generation!==generation) fail();
      const bytes=await boundedBody(response,t.bytes);
      if(digest(bytes)!==t.sha256) fail();
      return {bytes,generation};
    } finally { await discard(response); }
  }
  return {
    async put(t,body) {
      const response=await send('put',t,body);
      try { if(![200,201].includes(response.status)) fail(); } finally { await discard(response); }
      // Exact readback before quarantine evidence. Its egress is budgeted.
      const result=await getExact(t);
      return {generation:result.generation,sha256:t.sha256,bytes:t.bytes,mime:t.mime};
    },
    get: getExact,
    async remove(t) {
      // Obtain exact bytes/hash before deletion; never delete a caller-chosen key.
      const result=await getExact({...t,deadline:resource.expiresAt});
      const verified={...t,generation:result.generation,deadline:resource.expiresAt};
      const response=await send('delete',verified);
      try { if(![200,204].includes(response.status)) fail(); } finally { await discard(response); }
      // HEAD/404 alone can mask denied permissions. Require independent authoritative
      // provider listing/absence proof (and no derived/version/cache copies).
      return verified;
    }
  };
}
// Chat/room attachments have a server-recorded send clock, not a caller or
// upload-creation clock. Other route purposes retain their own policies.
const messageKinds=new Set(['private-media','room-media','recorded-voice','recorded-video']);
const FOUR_HOURS=4*60*MIN;
export function messageDeadline(t,p,now,requireSent=false) {
  if(!p||!matches(p,t,['provider','kind','target','objectId','uid'])||
    p.serverRecordVerified!==true||!id(p.evidenceRef)||!id(p.recordRevision)||
    !id(t.messageId)||p.messageId!==t.messageId||p.scope!==t.linkedScope||!int(p.checkedAt)||p.checkedAt>now||now-p.checkedAt>30_000||
    !int(p.policyDeleteBy)||!int(t.deleteBy)||!int(t.createdAt)||
    p.createdAt!==t.createdAt||t.createdAt>now||!['direct','room'].includes(p.scope))fail();
  if((t.kind==='private-media'&&p.scope!=='direct')||
     (t.kind==='room-media'&&p.scope!=='room'))fail();
  let deadline=Math.min(t.deleteBy,p.policyDeleteBy);
  // A temporary conversation's earlier deadline governs every linked object.
  if(p.scope==='direct') {
    if(p.mode==='temporary'){
      if(!id(p.firstMessageId)||!int(p.firstSuccessfulMessageAt)||p.firstSuccessfulMessageAt>now||
        !int(p.temporaryExpiresAt)||p.temporaryExpiresAt<p.firstSuccessfulMessageAt)fail();
      const whole=p.firstSuccessfulMessageAt+FOUR_HOURS;
      if(!int(whole))fail();
      deadline=Math.min(deadline,whole,p.temporaryExpiresAt);
    } else if(!['normal','important','unestablished'].includes(p.mode))fail();
  } else if(p.mode!=='room')fail();
  if(p.state==='pending') {
    // Pre-send quarantine is not the successful-send retention clock. It
    // has an independent bounded expiry, and cannot be returned to users.
    if(requireSent||p.mediaSentAt!==null||p.linkedMessageId!==null||
      !int(p.stagingDeleteBy)||p.stagingDeleteBy<=t.createdAt||
      p.stagingDeleteBy>t.createdAt+FOUR_HOURS)fail();
    deadline=Math.min(deadline,p.stagingDeleteBy);
  } else if(p.state==='sent') {
    if(!requireSent||p.mode==='unestablished'||p.successfullySent!==true||
      p.linkedMessageId!==p.messageId||!int(p.mediaSentAt)||p.mediaSentAt<t.createdAt||
      p.mediaSentAt>now||p.messageCreatedAt!==p.mediaSentAt||
      (p.mode==='temporary'&&p.mediaSentAt<p.firstSuccessfulMessageAt))fail();
    const media=p.mediaSentAt+FOUR_HOURS;
    if(!int(media))fail();
    deadline=Math.min(deadline,media);
  } else fail();
  if(deadline<=now)fail();
  return deadline;
}
const routeFields=['provider','kind','target','objectId','uid','revision','operationId'];
// Private trusted-server composition only. No exported browser/HTTP endpoint.
// Every dependency is explicit and production state starts unavailable.
export function privateStorage(deps) {
  const now=deps.now;
  const requireDeps=['resourceReadback','admit','reserveUpload','claimUpload','quarantined','cleanupRequired','verifyScanner','releaseScanned','reserveRead','confirmRead','claimCleanup','verifyCleanup','verifyAbsent','confirmDeleted','providerRequest','authorizeUserDelete'];
  if(typeof now!=='function' || requireDeps.some(k=>typeof deps[k]!=='function')) fail();
  async function resource(provider, cleanup=false) {
    if (!Object.hasOwn(RESOURCES,provider)) fail();
    return verifyResource(provider,await deps.resourceReadback(provider),now(),cleanup);
  }
  async function auth(ctx,req,op) {
    if(!ctx || !id(req.target) || !id(req.operationId) || !Object.hasOwn(kinds,req.kind)) fail();
    const r=await resource(req.provider);
    const a=await deps.admit(ctx,{provider:req.provider,kind:req.kind,target:req.target,operation:op});
    if(!a || a.project!=='mawda-app-2026' || a.projectNumber!=='697303475139' ||
       !id(a.uid) || !id(a.deviceId) || !id(a.revision) || !int(a.expiresAt) ||
       a.expiresAt<=now() || a.expiresAt-now()>30_000 ||
       !matches(a,{provider:req.provider,kind:req.kind,target:req.target,operation:op},['provider','kind','target','operation']) ||
       !['firebaseVerified','appCheckVerified','deviceBound','nonceVerified','emailVerified','activeMember','consented','permitted'].every(k=>a[k]===true) ||
       a.revoked!==false || a.anonymous!==false || r.expiresAt<=now() || r.usage.cycleEnd<=now()) fail();
    return {r,a};
  }
  function ticket(t,expected,extra=[]) {
    if (!t || !objectId(t.objectId) || !matches(t,expected,[...routeFields,...extra]) ||
        !int(t.bytes) || t.bytes>MAX || !kinds[t.kind]?.includes(t.mime) ||
        !int(t.deleteBy) || !int(t.createdAt) || t.deleteBy<=t.createdAt) fail();
    return t;
  }
  async function retentionDeadline(t, requireSent=false) {
    if(!messageKinds.has(t.kind))return t.deleteBy;
    if(typeof deps.retentionReadback!=='function')fail();
    // Independently read authoritative exact attachment/message/conversation,
    // never accept client timestamps or an unverified upload-created fallback.
    const proof=await deps.retentionReadback({provider:t.provider,objectId:t.objectId,kind:t.kind,target:t.target});
    return messageDeadline(t,proof,now(),requireSent);
  }
  async function reserve(ctx,req) {
    const {r,a}=await auth(ctx,req,'write');
    if(!int(req.bytes)||req.bytes>r.maxBytes||!kinds[req.kind].includes(req.mime)) fail();
    const proposed={provider:r.provider,kind:req.kind,target:req.target,uid:a.uid,deviceId:a.deviceId,revision:a.revision,
      objectId:randomUUID(),operationId:req.operationId,bytes:req.bytes,mime:req.mime};
    // Ledger chooses the approved per-service retention (not user input), reserves
    // storage, scan/read/delete/absence probes, worst-case egress and cleanup headroom.
    const budget=uploadBudget(req.bytes);
    const t=ticket(await deps.reserveUpload(proposed,r,a,budget),proposed,['bytes','mime','deviceId']);
    if(t.state!=='reserved'||t.createdAt>now()||t.deleteBy<=now()||!int(t.uploadUntil)||t.uploadUntil<=now()) fail();
    requireReceipt(r,t,t.uploadReceipt,budget,'upload',req.operationId,now());
    const admissionDeadline=Math.min(t.uploadUntil,a.expiresAt,r.expiresAt,r.usage.cycleEnd);
    const deadline=Math.min(admissionDeadline,await retentionDeadline(t));
    // Do not issue an expired reservation. The durable ledger entry is left
    // intact; no upload occurred, so this is not authority for delete/refund.
    if(now()>=deadline)fail();
    return {objectId:t.objectId,state:'reserved'}; // no provider paths, tokens, or URLs.
  }
  async function upload(ctx,req,body) {
    const {r,a}=await auth(ctx,req,'write');
    if(!objectId(req.objectId)||!Buffer.isBuffer(body)||body.length>r.maxBytes||!body.length) fail();
    // Clone untrusted input before checking/hash/transport to prevent mutation race.
    const bytes=Buffer.from(body);
    const expected={...req,uid:a.uid,deviceId:a.deviceId,revision:a.revision};
    const t=ticket(await deps.claimUpload(expected,r,a,digest(bytes)),expected,['deviceId']);
    let proof,deadline;
    try {
      if(t.state!=='uploading'||t.bytes!==bytes.length||t.sha256!==digest(bytes)||!sniff(bytes,t.mime)||
         t.deleteBy<=now()||!int(t.uploadUntil)||t.uploadUntil<=now()) fail();
      requireReceipt(r,t,t.uploadReceipt,uploadBudget(t.bytes),'upload',req.operationId,now());
      // Neither a provider readback nor an access/financial quota admission
      // can be treated as valid past its original independently verified limit.
      const admissionDeadline=Math.min(t.uploadUntil,a.expiresAt,r.expiresAt,r.usage.cycleEnd);
      deadline=Math.min(admissionDeadline,await retentionDeadline(t));
      proof=await transport(r.provider,deps.providerRequest,r,now).put({...t,deadline},bytes);
      if(now()>=deadline) fail();
      await deps.quarantined(t,proof); // CAS state, exact generation/hash; never release.
    } catch { await deps.cleanupRequired(t,proof??null); fail(); }
    // The CAS succeeded; a late response is unavailable but must never
    // re-enter cleanupRequired, which is only for an unresolved uploading
    // state. Leave the immutable quarantine and its held cleanup allocation.
    if(now()>=deadline)fail();
    return {objectId:t.objectId,state:'quarantined'};
  }
  async function release(proof) {
    const p=await deps.verifyScanner(proof);
    if(!p||!objectId(p.objectId)||!isHash(p.sha256)||!p.generation||
       !['clean','contentScanned','malwareScanned','policyPass','scannerAuthenticated'].every(k=>p[k]===true)) fail();
    const r=await resource(p.provider);
    // CAS current target/member/permission, exact generation+hash, scanner policy
    // and expiry. No client endpoint, no physical move/copy/cache, no deadline extension.
    await deps.releaseScanned(p,r,now());
  }
  async function read(ctx,req) {
    const {r,a}=await auth(ctx,req,'read');
    if(!objectId(req.objectId)) fail();
    const expected={...req,uid:a.uid,deviceId:a.deviceId,revision:a.revision};
    // Reader UID may differ from uploader; ledger verifies true current audience.
    const t=await deps.reserveRead(expected,r,a,{classB:1,uncachedBytes:'exact-ticket-bytes'});
    if(!t||!matches(t,expected,['provider','kind','target','objectId'])||t.state!=='released'||
       !int(t.bytes)||t.bytes>r.maxBytes||!isHash(t.sha256)||!t.generation||
       !int(t.deleteBy)||t.deleteBy<=now()||!kinds[t.kind]?.includes(t.mime)) fail();
    requireReceipt(r,t,t.readReceipt,readBudget(t.bytes),'read',req.operationId,now());
    const admissionDeadline=Math.min(a.expiresAt,r.expiresAt,r.usage.cycleEnd);
    const deadline=Math.min(admissionDeadline,await retentionDeadline(t,true));
    const result=await transport(r.provider,deps.providerRequest,r,now).get({...t,deadline});
    if(now()>=deadline) fail();
    if(await deps.confirmRead(expected,t,r,a,now())!==true || now()>=deadline) fail();
    // Evaluate the final clock only AFTER the last asynchronous policy read.
    // Its response may be valid even though the earlier admission expired.
    const finalDeadline=messageKinds.has(t.kind)?Math.min(deadline,await retentionDeadline(t,true)):deadline;
    if(now()>=finalDeadline)fail();
    return {body:result.bytes,mime:t.mime,headers:{'cache-control':'private, no-store, max-age=0','x-content-type-options':'nosniff','content-disposition':'attachment'}};
  }
  async function requestDelete(ctx,req) {
    const {r,a}=await auth(ctx,req,'delete');
    if(!objectId(req.objectId)) fail();
    // Atomic current authorization and tombstone before cleanup; no direct client erase.
    await deps.authorizeUserDelete({...req,uid:a.uid,deviceId:a.deviceId,revision:a.revision},r,a);
    return {objectId:req.objectId,state:'cleanup-pending'};
  }
  async function destroy(systemProof) {
    const p=await deps.verifyCleanup(systemProof);
    if(!p||!objectId(p.objectId)||!id(p.operationId)||p.systemAuthenticated!==true) fail();
    const r=await resource(p.provider,true);
    // Separate cleanup quota reserve; cleanup remains blocked if provider entitlement
    // cannot guarantee no charge. Alarm/retry outside request and before deadline.
    const t=await deps.claimCleanup(p,r,now());
    if(!t||t.provider!==p.provider||t.objectId!==p.objectId||t.state!=='deleting'||
       !int(t.bytes)||t.bytes>r.maxBytes||!isHash(t.sha256)||!kinds[t.kind]?.includes(t.mime)) fail();
    requireReceipt(r,t,t.cleanupReceipt,cleanupBudget(t.bytes),'cleanup',p.operationId,now());
    const verified=await transport(r.provider,deps.providerRequest,r,now).remove(t);
    const proof=await deps.verifyAbsent(verified,r);
    if(!proof||!matches(proof,verified,['provider','objectId','generation','sha256'])||
       proof.authorizedListing!==true||proof.objectAbsent!==true||proof.derivedAbsent!==true||
       proof.versionsAbsent!==true||proof.cacheAbsent!==true) fail();
    if(r.provider==='tigris'&&(proof.listPrincipalRef!==r.absencePolicy.principalRef||
      proof.listPrefix!==keyFor(t.objectId)||proof.listAccount!==r.account||
      proof.listBucket!==r.bucket||proof.listComplete!==true||
      !id(proof.listEvidenceRef)||!int(proof.listCheckedAt)||
      proof.listCheckedAt>now()||now()-proof.listCheckedAt>30_000))fail();
    await deps.confirmDeleted(verified,proof);
  }
  return Object.freeze({reserve,upload,release,read,requestDelete,destroy});
}
