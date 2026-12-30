const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {createSupportDesk,SUPPORT_MESSAGE_LIMITS} = require('../lib/support-desk-domain.js');
const key = (name)=>name.padEnd(16,'_');
const grant = (desk)=>({desk,preview:true,reply:true,manage:true});
function fixture() {
  let seq=0, now=1000, tail=Promise.resolve();
  const hooks={};
  const principals=new Map(), state={tickets:new Map(),dedupes:new Map(),audits:[]};
  const actor=(name,kind,additional={})=>principals.set(key(name),{key:key(name),kind,verified:true,active:true,expiresAtMs:5000,...additional});
  actor('member','member');actor('other','member');actor('visitor','visitor');actor('guest','guest');
  actor('admin1','staff',{personalId:'002',role:'platform_admin',grants:[grant('general')]});
  actor('admin2','staff',{personalId:'003',role:'platform_admin',grants:[grant('general')]});
  actor('media1','staff',{personalId:'004',role:'ad_general_supervisor',ordinal:1,grants:[grant('ads')]});
  actor('media5','staff',{personalId:'005',role:'ad_general_supervisor',ordinal:5,grants:[grant('media_workspace')]});
  actor('media6','staff',{personalId:'006',role:'ad_general_supervisor',ordinal:6,grants:[grant('ads')]});
  actor('tech','staff',{personalId:'007',role:'Digital Technology Admin',grants:[grant('digital_technology')]});
  actor('owner','owner',{personalId:'001',sovereignVerified:true});
  actor('fakeowner','owner',{personalId:'001',sovereignVerified:false});
  actor('wrongrole','staff',{personalId:'008',role:'advertising_representative',grants:[grant('ads')]});
  actor('crossadmin','staff',{personalId:'009',role:'platform_admin',grants:[grant('ads')]});
  const store={transaction(cb) {
    // Serialization and transaction rollback are intentional fixture guarantees,
    // not proof of Firestore deployment or concurrency semantics.
    const result=tail.then(async()=>{
      const work=structuredClone(state), readSet=new Map();
      let deadline=Infinity;
      const tx={
        principal:async k=>{
          const p=structuredClone(principals.get(k)??null);
          if(!readSet.has(k)) readSet.set(k,JSON.stringify(p));
          return p;
        },
        ticket:async k=>{await hooks.afterTicket?.();return structuredClone(work.tickets.get(k)??null);},
        dedupe:async k=>{await hooks.afterDedupe?.();return structuredClone(work.dedupes.get(k)??null);},
        requireBefore:t=>{deadline=Math.min(deadline,t);},
        createTicket:t=>{assert(!work.tickets.has(t.id));work.tickets.set(t.id,structuredClone(t));},
        saveTicket:t=>{assert(work.tickets.has(t.id));work.tickets.set(t.id,structuredClone(t));},
        createDedupe:(k,v)=>{assert(!work.dedupes.has(k));work.dedupes.set(k,v);},
        audit:e=>work.audits.push(e),
      };
      if(hooks.noFence) delete tx.requireBefore;
      const answer=await cb(tx);
      await hooks.beforeCommit?.();
      if(now>=deadline || [...readSet].some(([k,v])=>v!==JSON.stringify(principals.get(k)??null))) throw Error('SUPPORT_ACCESS_DENIED');
      Object.assign(state,work);
      await hooks.afterCommit?.();
      return answer;
    }); tail=result.catch(()=>{});return result;
  }};
  const api=createSupportDesk({store,now:()=>now,newTicketId:()=>key('ticket'+ ++seq),
    digest:s=>createHash('sha256').update(s).digest('hex')});
  const input=(desk='general',requestId=key('request1'))=>({desk,category:'technical_issue',subject:'Private problem',message:'Sensitive member content',priority:'normal',requestId});
  const create=(desk,actor='member')=>api.create(key(actor),input(desk));
  const reply=(actor,id,messageId=key('reply1'),channel='service',message='Response')=>api.reply(key(actor),{ticketId:id,channel,messageId,message});
  const read=(actor,id,channel='service')=>api.read(key(actor),id,channel);
  const transition=(actor,id,nextStatus,reason='Documented reason')=>api.transition(key(actor),{ticketId:id,nextStatus,reason});
  return {api,state,principals,actor,create,input,reply,read,transition,hooks,time:v=>{now=v;}};
}
const denied=/SUPPORT_ACCESS_DENIED/;
const invalid=/SUPPORT_INVALID_INPUT/;
test('visitor/guest can create own general ticket without inheriting member identity; input cannot impersonate',async()=>{
  const f=fixture(), {id}=await f.create('general','visitor');
  assert.equal((await f.read('visitor',id)).messages[0].body,'Sensitive member content');
  await assert.rejects(f.read('member',id),denied);
  await assert.rejects(f.create('ads','guest'),denied);
  await assert.rejects(f.create('digital_technology','visitor'),denied);
  assert.throws(()=>f.api.create(key('visitor'),{...f.input(),senderUid:key('member')}),invalid);
  assert.throws(()=>f.api.create(key('visitor'),{...f.input(),category:'arbitrary PII'}),invalid);
});
test('idempotent create never duplicates or silently changes payload',async()=>{
  const f=fixture(), [a,b]=await Promise.all([f.create('general'),f.create('general')]);
  assert.equal(a.id,b.id);assert.equal(f.state.tickets.size,1);
  await assert.rejects(f.api.create(key('member'),{...f.input(),subject:'Different problem'}),invalid);
  assert.equal(f.state.audits.length,2);
});
test('queue preview is minimal, desk-scoped and does not assign or reveal message',async()=>{
  const f=fixture(), {id}=await f.create('general');
  const preview=await f.api.preview(key('admin1'),id);
  assert.deepEqual(Object.keys(preview),['id','desk','category','priority','status','createdAt']);
  assert.equal(f.state.tickets.get(id).assignee,null);
  await assert.rejects(f.read('admin1',id),denied);
  await assert.rejects(f.api.preview(key('media1'),id),denied);
});
test('simultaneous first valid replies yield exactly one atomic claim and one delivered reply',async()=>{
  const f=fixture(), {id}=await f.create('general');
  const replies=await Promise.allSettled([f.reply('admin1',id,key('reply1')),f.reply('admin2',id,key('reply2'))]);
  assert.equal(replies.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(replies.filter(x=>x.status==='rejected').length,1);
  const ticket=f.state.tickets.get(id);
  assert.equal(ticket.status,'assigned');assert.equal(ticket.service.length,2);
  assert.equal(f.state.audits.filter(e=>e.action==='first_agent_reply_claim').length,1);
  const winner=ticket.assignee===key('admin1')?'admin1':'admin2', loser=winner==='admin1'?'admin2':'admin1';
  await f.reply(winner,id,ticket.service[1].id);
  assert.equal(f.state.tickets.get(id).service.length,2);
  await assert.rejects(f.read(loser,id),denied);await assert.rejects(f.reply(loser,id,key('reply3')),denied);
  await assert.rejects(f.api.preview(key(loser),id),denied);
});
test('explicit role, individual desk grant and Media Admin ordinal enforced; no implicit privilege',async()=>{
  const f=fixture(), {id}=await f.create('ads');
  for(const name of ['media5','media6','wrongrole','admin1','crossadmin','tech','fakeowner']) {
    await assert.rejects(f.reply(name,id,key('reply_'+name)),denied);
  }
  await f.reply('media1',id);assert.equal(f.state.tickets.get(id).assignee,key('media1'));
  const d=await f.api.create(key('member'),f.input('digital_technology',key('request2')));
  await f.reply('tech',d.id);assert.equal(f.state.tickets.get(d.id).assignee,key('tech'));
  const m=await f.api.create(key('member'),f.input('media_workspace',key('request3')));
  await f.reply('media5',m.id);assert.equal(f.state.tickets.get(m.id).assignee,key('media5'));
});
test('separate sovereign customer channel is not a staff or user-private thread; owner direct reply does not claim',async()=>{
  const f=fixture(), {id}=await f.create('general');
  await f.reply('member',id,key('ownerrequest'),'sovereign_customer','Direct complaint');
  await f.reply('owner',id,key('ownerreply'),'sovereign_customer','Owner response');
  assert.equal(f.state.tickets.get(id).assignee,null);
  await f.reply('owner',id,key('ownerhelp'),'service');
  assert.equal(f.state.tickets.get(id).assignee,null);
  await f.reply('admin1',id);
  assert.equal((await f.read('admin1',id)).messages.length,3);
  assert.equal((await f.read('member',id,'sovereign_customer')).messages.length,2);
  await assert.rejects(f.read('admin1',id,'sovereign_customer'),denied);
  await assert.rejects(f.reply('admin1',id,key('bad'),'sovereign_customer'),denied);
  assert.throws(()=>f.read('owner',id,'private_chat'),invalid);
  assert.throws(()=>f.read('owner',id,'staff_administration'),invalid);
});
test('revoked, expired and unverified staff/owner rejected even after assignment',async()=>{
  const f=fixture(), {id}=await f.create('general'); await f.reply('admin1',id);
  f.principals.get(key('admin1')).grants=[];
  await assert.rejects(f.read('admin1',id),denied);await assert.rejects(f.reply('admin1',id,key('new_reply')),denied);
  f.principals.get(key('admin1')).grants=[grant('general')];f.principals.get(key('admin1')).active=false;
  await assert.rejects(f.read('admin1',id),denied);
  f.principals.get(key('owner')).sovereignVerified=false;await assert.rejects(f.read('owner',id),denied);
  f.time(5000);await assert.rejects(f.read('member',id),denied);
});
test('state changes require scoped management and documented valid transitions; close is not claim or punishment',async()=>{
  const f=fixture(), {id}=await f.create('general');await f.reply('admin1',id);
  await assert.rejects(f.transition('admin2',id,'processing'),denied);
  await assert.rejects(f.transition('admin1',id,'closed'),invalid);
  await f.transition('admin1',id,'processing');await f.transition('admin1',id,'information_requested');
  await f.transition('admin1',id,'resolved');await f.transition('admin1',id,'closed','Resolution accepted and recorded');
  await assert.rejects(f.reply('admin1',id,key('closedreply')),denied);
  assert.equal(f.state.tickets.get(id).status,'closed');
  assert.equal(f.state.audits.filter(x=>x.action==='status_transition').length,4);
  assert.equal(f.state.audits.at(-1).reason,'Resolution accepted and recorded');
});
test('owner-only reassignment revokes old access, records both identities and preserves conversation',async()=>{
  const f=fixture(),{id}=await f.create('general');await f.reply('admin1',id);
  const x={ticketId:id,targetKey:key('admin2'),reason:'Documented temporary unavailability'};
  await assert.rejects(f.api.reassign(key('admin1'),x),denied);
  await assert.rejects(f.api.reassign(key('owner'),{...x,targetKey:key('media1')}),denied);
  await f.api.reassign(key('owner'),x);
  await assert.rejects(f.read('admin1',id),denied);
  assert.equal((await f.read('admin2',id)).messages.length,2);
  assert.equal(f.state.tickets.get(id).status,'transferred');
  const change=f.state.audits.find(a=>a.action==='reassigned');
  assert.equal(change.previousAssignee,key('admin1'));assert.equal(change.nextAssignee,key('admin2'));
});

test('expiry crossing awaited ticket or dedupe reads rejects operation without writes or read receipt',async()=>{
  for(const operation of ['read','reply','duplicate-create']) {
    const f=fixture(),{id}=await f.create('general');
    const before=structuredClone(f.state);
    if(operation==='duplicate-create') f.hooks.afterDedupe=()=>f.time(5000);
    else f.hooks.afterTicket=()=>f.time(5000);
    await assert.rejects(operation==='read'?f.read('member',id):
      operation==='reply'?f.reply('admin1',id):f.create('general'),denied);
    assert.deepEqual(f.state,before);
  }
  const f=fixture();f.hooks.afterDedupe=()=>f.time(5000);
  await assert.rejects(f.create('general'),denied);assert.equal(f.state.tickets.size,0);
});
test('revocation during ticket read or after last fresh check aborts claim atomically',async()=>{
  for(const hook of ['afterTicket','beforeCommit']) {
    const f=fixture(),{id}=await f.create('general');
    const before=structuredClone(f.state);
    f.hooks[hook]=()=>{f.principals.get(key('admin1')).grants=[];};
    await assert.rejects(f.reply('admin1',id),denied);
    assert.deepEqual(f.state,before);
  }
});
test('missing commit fence or expiry at commit refuses all writes',async()=>{
  const f=fixture(),{id}=await f.create('general'),before=structuredClone(f.state);
  f.hooks.noFence=true;await assert.rejects(f.reply('admin1',id),denied);
  f.hooks.noFence=false;f.hooks.beforeCommit=()=>f.time(5000);
  await assert.rejects(f.reply('admin1',id),denied);
  assert.deepEqual(f.state,before);
});
test('expiry after lawful commit suppresses response; committed idempotency is preserved',async()=>{
  const f=fixture();f.hooks.afterCommit=()=>f.time(5000);
  await assert.rejects(f.create('general'),denied);
  assert.equal(f.state.tickets.size,1);assert.equal(f.state.dedupes.size,1);
});
test('target expiry at reassignment commit denies without changing old assignment',async()=>{
  const f=fixture(),{id}=await f.create('general');await f.reply('admin1',id);
  f.principals.get(key('admin2')).expiresAtMs=2000;
  f.hooks.beforeCommit=()=>f.time(2000);
  await assert.rejects(f.api.reassign(key('owner'),{ticketId:id,targetKey:key('admin2'),reason:'Documented handover'}),denied);
  assert.equal(f.state.tickets.get(id).assignee,key('admin1'));
});
test('UTF-8 body boundary and 32 messages per channel; no truncation, no blocked owner channel',async()=>{
  const f=fixture(),{id}=await f.create('general');
  assert.equal(SUPPORT_MESSAGE_LIMITS.perChannel,32);
  assert.equal(SUPPORT_MESSAGE_LIMITS.bodyUtf8Bytes,4000);
  const max='أ'.repeat(2000); // 4000 bytes, not 4000 characters
  assert.throws(()=>f.reply('member',id,key('oversize'),'service',max+'أ'),invalid);
  await f.reply('member',id,key('maxbody'),'service',max);
  for(let i=2;i<32;i++) await f.reply('member',id,key('msg'+i),'service',max);
  const full=structuredClone(f.state);
  await assert.rejects(f.reply('admin1',id,key('overflow')),/SUPPORT_MESSAGE_CAPACITY_REACHED/);
  assert.deepEqual(f.state,full);assert.equal(f.state.tickets.get(id).assignee,null);
  await f.reply('member',id,key('maxbody'),'service',max); // exact replay allowed
  assert.equal((await f.read('member',id)).messages.length,32);
  for(let i=0;i<32;i++) await f.reply('member',id,key('owner'+i),'sovereign_customer',max);
  const all=structuredClone(f.state);
  await assert.rejects(f.reply('owner',id,key('overowner'),'sovereign_customer'),/SUPPORT_MESSAGE_CAPACITY_REACHED/);
  assert.deepEqual(f.state,all);
  assert.equal((await f.read('owner',id,'sovereign_customer')).messages.length,32);
  assert(Buffer.byteLength(JSON.stringify(f.state.tickets.get(id)))<300000);
});
