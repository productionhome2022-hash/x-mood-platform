const test=require("node:test");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {createSupportDesk}=require("../lib/support-desk-domain");
const {createIsolatedFirestoreSupportStore,SUPPORT_REPOSITORY_PATHS:P}=require("../lib/support-desk-firestore-repository");
const key=n=>n.padEnd(16,"_");
const g=desk=>({desk,preview:true,reply:true,manage:true});
const hash=s=>createHash("sha256").update(s).digest("hex");
function fixture() {
  let now=1000, sequence=0, version=0, raceGate=null;
  const docs=new Map(), trace=[], hooks={};
  const seed=(path,data)=>docs.set(path,{version:++version,data:structuredClone(data)});
  const actor=(name,kind,more={})=>seed(P.fixturePrincipal+"/"+key(name),{
    key:key(name),kind,verified:true,active:true,expiresAtMs:5000,...more,
  });
  const principal=name=>P.fixturePrincipal+"/"+key(name);
  actor("customer","member");actor("other","member");actor("guest","guest");actor("visitor","visitor");
  actor("admin1","staff",{personalId:"002",role:"platform_admin",grants:[g("general")]});
  actor("admin2","staff",{personalId:"003",role:"platform_admin",grants:[g("general")]});
  actor("media","staff",{personalId:"004",role:"ad_general_supervisor",ordinal:5,grants:[g("ads")]});
  actor("tech","staff",{personalId:"005",role:"Digital Technology Admin",grants:[g("digital_technology")]});
  actor("owner","owner",{personalId:"001",sovereignVerified:true});
  // Real Firestore read-before-write shape, but synthetic MVCC and atomic
  // deadline validation. No SDK, connection, emulator, credential or account.
  const driver={kind:"same_process_isolated_fixture",async runFencedTransaction(work) {
    for(let attempt=0;attempt<5;attempt++){
      const reads=new Map(), staged=new Map();let deadline=Infinity, hasWrites=false;
      const snapshot=structuredClone(docs);
      const tx={
        async get(path){
          assert.equal(hasWrites,false,"Firestore requires reads before writes");
          trace.push(["get",path]);assert.match(path,/^supportDesk(?:FixturePrincipals|Tickets|TicketDedupe)\/[A-Za-z0-9_-]+$/);
          const d=snapshot.get(path);
          reads.set(path,d?.version??null);
          await hooks.afterRead?.(path);
          return structuredClone(d?.data??null);
        },
        create(path,data){
          hasWrites=true;trace.push(["create",path]);assert(!staged.has(path));staged.set(path,{kind:"create",data});
        },
        replaceRead(path,data){
          hasWrites=true;trace.push(["replace",path]);assert(reads.has(path)&&reads.get(path)!==null);assert(!staged.has(path));
          staged.set(path,{kind:"replace",data});
        },
        requireBefore(value){trace.push(["fence",value]);deadline=Math.min(deadline,value);},
      };
      if(hooks.noFence)delete tx.requireBefore;
      const result=await work(tx);
      await hooks.beforeCommit?.();
      if(raceGate&&attempt===0)await raceGate();
      // No await between version/fence verification and commit. This is the
      // fixture's extra atomic capability, not a feature of Admin Firestore.
      if(now>=deadline)throw Error("FENCED_TRANSACTION_EXPIRED");
      const conflict=[...reads].some(([p,v])=>(docs.get(p)?.version??null)!==v)||
        [...staged].some(([p,w])=>w.kind==="create"&&docs.has(p));
      if(conflict){trace.push(["retry",attempt]);continue;}
      for(const [p,w] of staged)seed(p,w.data);
      trace.push(["commit",staged.size]);
      return result;
    }
    throw Error("FENCED_TRANSACTION_CONFLICT");
  }};
  const store=createIsolatedFirestoreSupportStore({mode:"isolated_test",driver});
  const api=createSupportDesk({store,now:()=>now,newTicketId:()=>key("ticket"+ ++sequence),digest:hash});
  const input=(desk="general",requestId=key("request"))=>({desk,requestId,category:"technical_issue",subject:"Private subject",message:"Private body",priority:"normal"});
  const create=(desk,who="customer",rid=key("request"))=>api.create(key(who),input(desk,rid));
  const reply=(who,id,mid=key("reply"),channel="service",message="Respond")=>api.reply(key(who),{ticketId:id,messageId:mid,channel,message});
  const read=(who,id,channel="service")=>api.read(key(who),id,channel);
  const ticket=id=>docs.get(P.ticket+"/"+id)?.data;
  const audits=id=>[...docs].filter(([p])=>p.startsWith(P.ticket+"/"+id+"/audit/")).map(([,d])=>d.data);
  const race=()=>{let entered=0,release;const wait=new Promise(r=>release=r);raceGate=async()=>{if(++entered===2)release();await wait;};};
  return {api,store,driver,docs,trace,hooks,seed,actor,principal,input,create,reply,read,ticket,audits,race,time:t=>{now=t;}};
}
test("reject ordinary/Admin-like Firestore driver and production mode before touching any document",()=>{
  let calls=0;
  const driver={kind:"same_process_isolated_fixture",runFencedTransaction(){calls++;}};
  assert.throws(()=>createIsolatedFirestoreSupportStore({mode:"production",driver}),/SUPPORT_REPOSITORY_DENIED/);
  assert.throws(()=>createIsolatedFirestoreSupportStore({mode:"isolated_test",driver:{runTransaction(){calls++;}}}),/SUPPORT_REPOSITORY_DENIED/);
  assert.equal(calls,0);
});
test("duplicate concurrent requests commit one ticket, one dedupe and two audit events",async()=>{
  const f=fixture();f.race();
  const a=await Promise.all([f.create("general"),f.create("general")]);
  assert.equal(a[0].id,a[1].id);
  assert.equal([...f.docs.keys()].filter(p=>/^supportDeskTickets\/[^/]+$/.test(p)).length,1);
  assert.equal([...f.docs.keys()].filter(p=>p.startsWith(P.dedupe+"/")).length,1);
  assert.deepEqual(f.audits(a[0].id).map(x=>x.action).sort(),["created","queued"]);
  assert(f.trace.some(x=>x[0]==="retry"));
  assert(f.trace.filter(x=>x[0]==="create").every(x=>!x[1].includes("FixturePrincipals")));
});
test("optimistic concurrent first-agent claim conflicts/retries: one reply, one assigned employee",async()=>{
  const f=fixture(),{id}=await f.create("general");f.race();
  const results=await Promise.allSettled([f.reply("admin1",id,key("m1")),f.reply("admin2",id,key("m2"))]);
  assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
  assert.equal(results.filter(x=>x.status==="rejected").length,1);
  const t=f.ticket(id);assert.equal(t.service.length,2);
  assert.equal(t.status,"assigned");assert(f.trace.some(x=>x[0]==="retry"));
  assert.equal(f.audits(id).filter(e=>e.action==="first_agent_reply_claim").length,1);
  const winner=t.assignee===key("admin1")?"admin1":"admin2";
  const loser=winner==="admin1"?"admin2":"admin1";
  await f.reply(winner,id,t.service[1].id);
  assert.equal(f.ticket(id).service.length,2);
  await assert.rejects(f.read(loser,id),/SUPPORT_ACCESS_DENIED/);
});
test("deny role forgery, ordinal 6, incorrect office grant, owner without sovereign proof; no principal writes",async()=>{
  const f=fixture(),{id}=await f.create("ads");
  f.actor("fake","staff",{personalId:"006",role:"ad_general_supervisor",ordinal:6,grants:[g("ads")]});
  f.actor("wrong","staff",{personalId:"007",role:"platform_admin",grants:[g("ads")]});
  f.actor("representative","staff",{personalId:"008",role:"advertising_representative",grants:[g("ads")]});
  f.actor("notowner","owner",{personalId:"001",sovereignVerified:false});
  for(const name of ["fake","wrong","representative","notowner","tech","other"]) await assert.rejects(f.reply(name,id,key("msg"+name)),/SUPPORT_(REPOSITORY|ACCESS)_DENIED/);
  await f.reply("media",id);assert.equal(f.ticket(id).assignee,key("media"));
  assert(f.trace.filter(x=>x[0]==="replace").every(x=>x[1]===P.ticket+"/"+id));
});
test("privacy: customer-only, minimal unassigned preview, separated sovereign channel and no arbitrary paths",async()=>{
  const f=fixture(),{id}=await f.create("general");
  await assert.rejects(f.read("other",id),/SUPPORT_ACCESS_DENIED/);
  const preview=await f.api.preview(key("admin1"),id);
  assert(!("subject" in preview));assert(!("customer" in preview));assert(!("messages" in preview));
  await f.reply("customer",id,key("direct"),"sovereign_customer","Confidential owner concern");
  await f.reply("admin1",id);
  assert.equal((await f.read("admin1",id)).messages.length,2);
  await assert.rejects(f.read("admin1",id,"sovereign_customer"),/SUPPORT_ACCESS_DENIED/);
  assert.equal((await f.read("owner",id,"sovereign_customer")).messages.length,1);
  assert.throws(()=>f.read("owner",id,"private_chat"),/SUPPORT_INVALID_INPUT/);
  await assert.rejects(f.read("owner","../users/private"),/SUPPORT_INVALID_INPUT/);
  assert(!f.trace.some(x=>typeof x[1]==="string"&&x[1].includes("users/")));
  // Audit document never contains message bodies, keys from client payloads,
  // or Firestore-unsupported undefined fields.
  for(const a of f.audits(id)){
    assert(!("body" in a));assert(Object.values(a).every(v=>v!==undefined));
  }
});
test("revocation between read and commit retries against new grant, rejects and rolls back ticket/audit writes",async()=>{
  const f=fixture(),{id}=await f.create("general"),old=f.ticket(id),before=f.audits(id).length;
  let once=true;
  f.hooks.beforeCommit=()=>{if(once){once=false;f.actor("admin1","staff",{personalId:"002",role:"platform_admin",grants:[{...g("general"),reply:false}]});}};
  await assert.rejects(f.reply("admin1",id),/SUPPORT_ACCESS_DENIED/);
  assert.deepEqual(f.ticket(id),old);assert.equal(f.audits(id).length,before);assert(f.trace.some(x=>x[0]==="retry"));
});
test("commit-time expiry, missing fence and deadline crossing during read all roll back",async()=>{
  for(const circumstance of ["commit","read","missingFence"]){
    const f=fixture(),{id}=await f.create("general"),old=f.ticket(id),before=f.audits(id).length;
    if(circumstance==="commit")f.hooks.beforeCommit=()=>f.time(5000);
    if(circumstance==="read")f.hooks.afterRead=path=>{if(path===P.ticket+"/"+id)f.time(5000);};
    if(circumstance==="missingFence")f.hooks.noFence=true;
    await assert.rejects(f.reply("admin1",id),/FENCED_TRANSACTION_EXPIRED|SUPPORT_(ACCESS|REPOSITORY)_DENIED/);
    assert.deepEqual(f.ticket(id),old);assert.equal(f.audits(id).length,before);
  }
});
test("owner reassignment's earlier target expiry applies to the atomic transaction",async()=>{
  const f=fixture(),{id}=await f.create("general");await f.reply("admin1",id);
  f.actor("admin2","staff",{personalId:"003",role:"platform_admin",grants:[g("general")],expiresAtMs:1500});
  f.hooks.beforeCommit=()=>f.time(1500);
  await assert.rejects(f.api.reassign(key("owner"),{ticketId:id,targetKey:key("admin2"),reason:"Documented reason"}),/FENCED_TRANSACTION_EXPIRED/);
  assert.equal(f.ticket(id).assignee,key("admin1"));
  assert.equal(f.audits(id).filter(x=>x.action==="reassigned").length,0);
});
test("strict fixed-path adapter rejects malformed persisted dedupe, principal and unreviewed ticket data",async()=>{
  const f=fixture(),{id}=await f.create("general");
  const dedupePath=[...f.docs.keys()].find(p=>p.startsWith(P.dedupe+"/"));
  f.seed(dedupePath,{ticketId:id,inputDigest:"bad"});
  await assert.rejects(f.create("general"),/SUPPORT_REPOSITORY_DENIED/);
  f.seed(f.principal("customer"),{...f.docs.get(f.principal("customer")).data,claims:{super_admin:true}});
  await assert.rejects(f.read("customer",id),/SUPPORT_REPOSITORY_DENIED/);
  f.seed(P.ticket+"/"+id,{...f.ticket(id),unreviewed:"secret"});
  await assert.rejects(f.read("owner",id),/SUPPORT_ACCESS_DENIED/);
});
