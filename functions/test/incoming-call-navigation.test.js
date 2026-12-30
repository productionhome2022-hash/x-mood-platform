const test=require('node:test');
const assert=require('node:assert/strict');
const {resolveIncomingCallNavigation}=require('../lib/incoming-call-navigation.js');
const {createDirectChatId}=require('../lib/direct-chat-id.js');
const epoch=1000,uid='member-1',caller='member-2',callId='actual_call_number_1234';
const auth={uid,token:{firebase:{sign_in_provider:'password'}},appVerified:true};
const directId=createDirectChatId(uid,caller),roomId='private-room-id',rentalId='rental-1';
const stamp=n=>({toMillis:()=>n});
const profile=()=>({profileCompleted:true,age:30,accountStatus:'active',blockedUids:[]});
function fixture(scope='direct'){
  const targetId=scope==='direct'?directId:roomId;
  const call={callId,scope,targetId,callerUid:caller,mode:'audio',status:'ringing',
    lockCollectionVersion:2,participantUids:[uid,caller],acceptedUids:[],rejectedUids:[],leftUids:[],
    expiresAt:stamp(3000),...(scope==='room'?{rentalId}:{})};
  const rows=new Map([['callSessions/'+callId,call],['users/'+uid,profile()],['users/'+caller,profile()]]);
  const lock=scope==='direct'?'activeDirectCallMemberLocks/':'activeRoomGroupCallMemberLocks/';
  rows.set(lock+uid,{callId,status:'active'});rows.set(lock+caller,{callId,status:'active'});
  if(scope==='direct')rows.set('directChats/'+directId,{participantUids:[uid,caller]});
  else{
    rows.set('rooms/'+roomId,{roomId,rentalId,ownerUid:caller,status:'active',kind:'private',isRented:true,expiresAt:stamp(2500)});
    rows.set('roomRentals/'+rentalId,{rentalId,roomId,ownerUid:caller,status:'active',expiresAt:stamp(2100)});
    for(const member of [uid,caller])rows.set('rooms/'+roomId+'/members/'+member,{uid:member,role:'member'});
  }
  let now=epoch;
  const trace=[],intent={callId,scope,targetId};
  return {rows,trace,call,intent,lock,advance:n=>now=n, run:(input=intent,identity=auth,expired=()=>false)=>
    resolveIncomingCallNavigation(input,identity,async path=>{trace.push(path);return rows.get(path)??null;},()=>now,expired)};
}
test('exact authenticated private pair projects only route metadata with no message or role reads',async()=>{
  const f=fixture();
  const actual=await f.run();
  assert.deepEqual(actual,{navigationAllowed:true,callId,scope:'direct',targetId:directId,peerUid:caller,expiresAtMs:3000});
  assert.equal(f.trace.length,6);
  assert(f.trace.every(path=>!path.includes('messages')&&!path.includes('roles')));
});
test('malformed hint or identity rejects before any reads; unknown and forged call target disclose nothing',async()=>{
  for(const [input,identity] of [[{},auth],[{callId,scope:'direct',targetId:'x'},auth],[{callId,scope:'direct',targetId:directId,uid},auth],
    [{callId,scope:'direct',targetId:directId},{...auth,appVerified:false}],
    [{callId,scope:'direct',targetId:directId},{...auth,token:{firebase:{sign_in_provider:'anonymous'}}}]]){
    const f=fixture();assert.deepEqual(await f.run(input,identity),{navigationAllowed:false});assert.equal(f.trace.length,0);
  }
  for(const mutation of ['call','scope','recipient','caller','status','alreadyAccepted','rejected','left','expiry','lock']){
    const f=fixture();
    if(mutation==='call')f.rows.delete('callSessions/'+callId);
    if(mutation==='scope')f.call.scope='room';
    if(mutation==='recipient')f.call.participantUids=[caller,'other'];
    if(mutation==='caller')f.call.callerUid=uid;
    if(mutation==='status')f.call.status='accepted';
    if(mutation==='alreadyAccepted')f.call.acceptedUids=[uid];
    if(mutation==='rejected')f.call.rejectedUids=[uid];
    if(mutation==='left')f.call.leftUids=[uid];
    if(mutation==='expiry')f.advance(3000);
    if(mutation==='lock')f.rows.set(f.lock+uid,{callId:'different',status:'active'});
    assert.deepEqual(await f.run(),{navigationAllowed:false},mutation);
    assert(f.trace.every(path=>!path.startsWith('directChats/')&&!path.startsWith('users/')),mutation);
  }
});
test('direct pair eligibility, blocked peer, suspended reporter or expired chat deny route',async()=>{
  for(const mutation of ['blocked','reverse-blocked','age','suspended','pair','retention','caller-lock']){
    const f=fixture();
    if(mutation==='blocked')f.rows.get('users/'+uid).blockedUids=[caller];
    if(mutation==='reverse-blocked')f.rows.get('users/'+caller).blockedUids=[uid];
    if(mutation==='age')f.rows.get('users/'+uid).age=17;
    if(mutation==='suspended')f.rows.get('users/'+uid).isSuspended=true;
    if(mutation==='pair')f.rows.get('directChats/'+directId).participantUids=[uid,'other'];
    if(mutation==='caller-lock')f.rows.delete(f.lock+caller);
    assert.deepEqual(await f.run(f.intent,auth,()=>mutation==='retention'),{navigationAllowed:false},mutation);
  }
});
test('group route returns verified private room kind and earliest expiry, never default public or role',async()=>{
  const f=fixture('room');
  assert.deepEqual(await f.run(),{navigationAllowed:true,callId,scope:'room',targetId:roomId,roomKind:'private',expiresAtMs:2100});
  assert.equal(f.trace.length,10);
  for(const mutation of ['kind','missing-kind','room-id','rental-id','rental-expiry','missing-member','malformed-member','guest','missing-lock','account','blocked']){
    const g=fixture('room'),room=g.rows.get('rooms/'+roomId),rental=g.rows.get('roomRentals/'+rentalId);
    if(mutation==='kind')room.kind='public';
    if(mutation==='missing-kind')delete room.kind;
    if(mutation==='room-id')room.roomId='different';
    if(mutation==='rental-id')rental.rentalId='different';
    if(mutation==='rental-expiry')rental.expiresAt=stamp(epoch);
    if(mutation==='missing-member')g.rows.delete('rooms/'+roomId+'/members/'+uid);
    if(mutation==='malformed-member')g.rows.get('rooms/'+roomId+'/members/'+uid).uid='different';
    if(mutation==='guest')g.rows.get('rooms/'+roomId+'/members/'+uid).accountType='guest';
    if(mutation==='missing-lock')g.rows.delete(g.lock+caller);
    if(mutation==='account')g.rows.get('users/'+uid).isBanned=true;
    if(mutation==='blocked')g.rows.get('users/'+caller).blockedUids=[uid];
    assert.deepEqual(await g.run(),{navigationAllowed:false},mutation);
  }
});
test('late asynchronous expiry rejects even after all canonical reads',async()=>{
  const f=fixture('room');
  let now=epoch;
  const delayed=await resolveIncomingCallNavigation(f.intent,auth,async path=>{
    const row=f.rows.get(path)??null;if(path==='users/'+uid)now=3000;return row;
  },()=>now,()=>false);
  assert.deepEqual(delayed,{navigationAllowed:false});
});
