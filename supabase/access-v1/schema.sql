begin;
create schema xmood_access_v1;
revoke all on schema xmood_access_v1 from public, anon, authenticated;
create table xmood_access_v1.policy (
 singleton boolean primary key default true check(singleton),
 owner_uid text not null unique, owner_email text not null unique
);
create table xmood_access_v1.counter (
 singleton boolean primary key default true check(singleton),
 last_id bigint not null check(last_id>=1)
);
insert into xmood_access_v1.counter values(true,1);
create table xmood_access_v1.principals (
 uid text primary key, personal_id bigint not null unique check(personal_id>0),
 kind text not null check(kind in ('owner','member','guest')),
 email text, profile jsonb not null default '{}', status text not null default 'active', guest_until timestamptz,
 created_at timestamptz not null default now()
);
create table xmood_access_v1.devices (
 key_hash text primary key check(key_hash ~ '^[a-f0-9]{64}$'),
 uid text not null, jwk jsonb not null, status text not null check(status in ('pending','approved','revoked')),
 created_at timestamptz not null default now(), revoked_at timestamptz
);
create index on xmood_access_v1.devices(uid);
create table xmood_access_v1.challenges (
 id uuid primary key, uid text not null, key_hash text not null, jwk jsonb not null,
 purpose text not null, payload text not null, expires_at timestamptz not null,
 consumed boolean not null default false, created_at timestamptz not null default now()
);
create index on xmood_access_v1.challenges(uid,created_at);
create table xmood_access_v1.factors (
 uid text primary key, cipher jsonb not null, active boolean not null default false,
 last_step bigint not null default -1
);
create table xmood_access_v1.sessions (
 token_hash text primary key check(token_hash ~ '^[a-f0-9]{64}$'),
 uid text not null, key_hash text not null, expires_at timestamptz not null,
 revoked boolean not null default false, created_at timestamptz not null default now()
);
create index on xmood_access_v1.sessions(uid);
create table xmood_access_v1.trial_devices (key_hash text primary key, first_seen timestamptz not null default now());
create table xmood_access_v1.guest_cooldowns (key_hash text primary key, next_at timestamptz not null);
create table xmood_access_v1.audit (
 id bigint generated always as identity primary key, uid text not null,
 event text not null, key_hash text, at timestamptz not null default now()
);
revoke all on all tables in schema xmood_access_v1 from public, anon, authenticated;
revoke all on all sequences in schema xmood_access_v1 from public, anon, authenticated;
alter table xmood_access_v1.policy enable row level security;
alter table xmood_access_v1.counter enable row level security;
alter table xmood_access_v1.principals enable row level security;
alter table xmood_access_v1.devices enable row level security;
alter table xmood_access_v1.challenges enable row level security;
alter table xmood_access_v1.factors enable row level security;
alter table xmood_access_v1.sessions enable row level security;
alter table xmood_access_v1.trial_devices enable row level security;
alter table xmood_access_v1.guest_cooldowns enable row level security;
alter table xmood_access_v1.audit enable row level security;

create function public.xmood_access_v1_op(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,xmood_access_v1 as $$
declare
 u text:=p->>'uid'; k text:=p->>'keyHash'; d xmood_access_v1.devices%rowtype;
 a xmood_access_v1.principals%rowtype; c xmood_access_v1.challenges%rowtype;
 ss xmood_access_v1.sessions%rowtype; pol xmood_access_v1.policy%rowtype;
 f xmood_access_v1.factors%rowtype; n bigint; t bigint; vkind text; exp timestamptz;
begin
 if u is null or length(u) not between 1 and 128 or k is null or k !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_IDENTITY'; end if;
 if op='identify' then
  select * into pol from xmood_access_v1.policy where singleton;
  if found and pol.owner_uid=u and lower(pol.owner_email)=lower(coalesce(p->>'email','')) then return '{"kind":"owner"}'; end if;
  select * into a from xmood_access_v1.principals where uid=u and status='active';
  if not found then return '{"kind":"unregistered"}'; end if;
  return jsonb_build_object('kind',a.kind,'personalId',a.personal_id);
 elsif op='issue' then
  perform pg_advisory_xact_lock(71409202);
  if (select count(*) from xmood_access_v1.challenges where created_at>now()-interval '1 minute')>=1000 then raise exception 'RATE_LIMIT'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u,11));
  if (select count(*) from xmood_access_v1.challenges where uid=u and created_at>now()-interval '1 minute')>=30 then raise exception 'RATE_LIMIT'; end if;
  insert into xmood_access_v1.challenges(id,uid,key_hash,jwk,purpose,payload,expires_at)
   values((p->>'id')::uuid,u,k,p->'jwk',p->>'purpose',p->>'payload',now()+interval '2 minutes');
  return '{"ok":true}';
 elsif op='peek' then
  select * into c from xmood_access_v1.challenges where id=(p->>'id')::uuid and uid=u and key_hash=k and not consumed and expires_at>now();
  if not found then raise exception 'CHALLENGE_INVALID'; end if;
  return to_jsonb(c);
 elsif op='consume' then
  update xmood_access_v1.challenges set consumed=true where id=(p->>'id')::uuid and uid=u and key_hash=k
   and purpose=p->>'purpose' and not consumed and expires_at>now();
  if not found then raise exception 'CHALLENGE_INVALID'; end if;
  return '{"ok":true}';
 elsif op='owner_pending' then
  select * into pol from xmood_access_v1.policy where singleton;
  if not found or pol.owner_uid<>u or lower(pol.owner_email)<>lower(coalesce(p->>'email','')) then raise exception 'OWNER_NOT_AUTHORIZED'; end if;
  select * into d from xmood_access_v1.devices where key_hash=k for update;
  if found and (d.uid<>u or d.status='revoked') then raise exception 'DEVICE_REJECTED'; end if;
  if not found then insert into xmood_access_v1.devices values(k,u,p->'jwk','pending',now(),null); end if;
  insert into xmood_access_v1.audit(uid,event,key_hash) values(u,'owner_device_requested',k);
  return jsonb_build_object('status',coalesce(d.status,'pending'));
 elsif op='owner_state' then
  select * into pol from xmood_access_v1.policy where singleton;
  if not found or pol.owner_uid<>u or lower(pol.owner_email)<>lower(coalesce(p->>'email','')) then raise exception 'OWNER_NOT_AUTHORIZED'; end if;
  select * into d from xmood_access_v1.devices where key_hash=k and uid=u;
  if not found then return '{"status":"unknown"}'; end if;
  select * into f from xmood_access_v1.factors where uid=u;
  return jsonb_build_object('status',d.status,'factorActive',coalesce(f.active,false));
 elsif op='factor_attempt' then
  perform pg_advisory_xact_lock(hashtextextended(u,37));
  if (select count(*) from xmood_access_v1.audit where uid=u and event='factor_attempt' and at>now()-interval '5 minutes')>=5 then raise exception 'RATE_LIMIT'; end if;
  insert into xmood_access_v1.audit(uid,event,key_hash) values(u,'factor_attempt',k);
  return '{"ok":true}';
 elsif op='factor_login' then
  select * into f from xmood_access_v1.factors where uid=u and active;
  if not found then raise exception 'FACTOR_REQUIRED'; end if;
  return jsonb_build_object('cipher',f.cipher,'active',f.active,'lastStep',f.last_step);
 elsif op='factor_get' then
  select * into d from xmood_access_v1.devices where key_hash=k and uid=u and status='approved';
  if not found then raise exception 'DEVICE_REJECTED'; end if;
  select * into f from xmood_access_v1.factors where uid=u;
  if not found then return '{}'; end if;
  return jsonb_build_object('cipher',f.cipher,'active',f.active,'lastStep',f.last_step);
 elsif op='factor_start' then
  select * into pol from xmood_access_v1.policy where singleton;
  if not found or pol.owner_uid<>u then raise exception 'OWNER_NOT_AUTHORIZED'; end if;
  select * into d from xmood_access_v1.devices where key_hash=k and uid=u and status='approved';
  if not found then raise exception 'DEVICE_REJECTED'; end if;
  insert into xmood_access_v1.factors(uid,cipher) values(u,p->'cipher') on conflict(uid) do nothing;
  if not found then raise exception 'FACTOR_EXISTS'; end if;
  insert into xmood_access_v1.audit(uid,event,key_hash) values(u,'factor_started',k);
  return '{"ok":true}';
 elsif op='owner_session' then
  select * into pol from xmood_access_v1.policy where singleton;
  if not found or pol.owner_uid<>u or lower(pol.owner_email)<>lower(coalesce(p->>'email','')) then raise exception 'OWNER_NOT_AUTHORIZED'; end if;
  select * into d from xmood_access_v1.devices where key_hash=k and uid=u and status='approved' for update;
  if not found then raise exception 'DEVICE_REJECTED'; end if;
  t:=(p->>'step')::bigint;
  update xmood_access_v1.factors set active=true,last_step=t where uid=u and last_step<t;
  if not found then raise exception 'FACTOR_REPLAY'; end if;
  select * into a from xmood_access_v1.principals where uid=u;
  if not found or a.kind<>'owner' or a.personal_id<>1 or a.status<>'active' then raise exception 'OWNER_NOT_AUTHORIZED'; end if;
  exp:=now()+interval '15 minutes';
 elsif op='member_session' or op='guest_session' then
  vkind:=case when op='guest_session' then 'guest' else 'member' end;
  select * into pol from xmood_access_v1.policy where singleton;
  if found and pol.owner_uid=u then raise exception 'OWNER_PATH_REQUIRED'; end if;
  perform pg_advisory_xact_lock(71409201);
  select * into a from xmood_access_v1.principals where uid=u for update;
  if found then
   if a.kind<>vkind or a.status<>'active' then raise exception 'ACCOUNT_REJECTED'; end if;
   if vkind='guest' and (a.guest_until is null or a.guest_until<=now()) then raise exception 'GUEST_EXPIRED'; end if;
   select * into d from xmood_access_v1.devices where key_hash=k and uid=u and status='approved';
   if not found then
    if vkind<>'member' then raise exception 'NEW_DEVICE_REQUIRES_APPROVAL'; end if;
    t:=(p->>'step')::bigint;
    update xmood_access_v1.factors set last_step=t where uid=u and active and last_step<t;
    if not found then raise exception 'FACTOR_REQUIRED'; end if;
    if exists(select 1 from xmood_access_v1.devices where key_hash=k) then raise exception 'DEVICE_REJECTED'; end if;
    if not exists(select 1 from xmood_access_v1.trial_devices where key_hash=k) then
     if (select count(*) from xmood_access_v1.trial_devices)>=50 then raise exception 'TRIAL_CAPACITY'; end if;
     insert into xmood_access_v1.trial_devices(key_hash) values(k);
    end if;
    insert into xmood_access_v1.devices(key_hash,uid,jwk,status) values(k,u,p->'jwk','approved');
   end if;
  else
   if coalesce((p->>'consent')::boolean,false) is not true then raise exception 'CONSENT_REQUIRED'; end if;
   if exists(select 1 from xmood_access_v1.devices where key_hash=k and status<>'revoked') then raise exception 'DEVICE_IN_USE'; end if;
   if vkind='guest' and exists(select 1 from xmood_access_v1.guest_cooldowns where key_hash=k and next_at>now()) then raise exception 'GUEST_COOLDOWN'; end if;
   if not exists(select 1 from xmood_access_v1.trial_devices where key_hash=k) then
    if (select count(*) from xmood_access_v1.trial_devices)>=50 then raise exception 'TRIAL_CAPACITY'; end if;
    insert into xmood_access_v1.trial_devices(key_hash) values(k);
   end if;
   update xmood_access_v1.counter set last_id=last_id+1 where singleton returning last_id into n;
   insert into xmood_access_v1.principals(uid,personal_id,kind,email,profile,guest_until) values(u,n,vkind,p->>'email',coalesce(p->'profile','{}'),case when vkind='guest' then now()+interval '60 minutes' else null end) returning * into a;
   insert into xmood_access_v1.devices(key_hash,uid,jwk,status) values(k,u,p->'jwk','approved');
   if vkind='guest' then insert into xmood_access_v1.guest_cooldowns values(k,now()+interval '24 hours')
    on conflict(key_hash) do update set next_at=excluded.next_at; end if;
  end if;
  exp:=case when vkind='guest' then a.guest_until else now()+interval '60 minutes' end;
 elsif op='member_factor_start' then
  select * into ss from xmood_access_v1.sessions where token_hash=p->>'tokenHash' and uid=u and key_hash=k and not revoked and expires_at>now();
  if not found then raise exception 'SESSION_INVALID'; end if;
  select * into a from xmood_access_v1.principals where uid=u and kind='member' and status='active';
  if not found then raise exception 'ACCOUNT_REJECTED'; end if;
  insert into xmood_access_v1.factors(uid,cipher) values(u,p->'cipher') on conflict(uid) do nothing;
  if not found then raise exception 'FACTOR_EXISTS'; end if;
  return '{"ok":true}';
 elsif op='member_factor_confirm' then
  select * into ss from xmood_access_v1.sessions where token_hash=p->>'tokenHash' and uid=u and key_hash=k and not revoked and expires_at>now();
  if not found then raise exception 'SESSION_INVALID'; end if;
  t:=(p->>'step')::bigint;
  update xmood_access_v1.factors set active=true,last_step=t where uid=u and last_step<t;
  if not found then raise exception 'FACTOR_REPLAY'; end if;
  return '{"ok":true}';
 elsif op='session_check' or op='device_list' or op='device_revoke' or op='device_approve' then
  select * into ss from xmood_access_v1.sessions where token_hash=p->>'tokenHash' and uid=u and key_hash=k and not revoked and expires_at>now();
  if not found then raise exception 'SESSION_INVALID'; end if;
  select * into d from xmood_access_v1.devices where key_hash=k and uid=u and status='approved';
  if not found then raise exception 'DEVICE_REJECTED'; end if;
  select * into a from xmood_access_v1.principals where uid=u and status='active';
  if not found then raise exception 'ACCOUNT_REJECTED'; end if;
  if op='session_check' then return jsonb_build_object('uid',u,'personalId',a.personal_id,'kind',a.kind,'profile',a.profile); end if;
  if a.kind<>'owner' then raise exception 'OWNER_REQUIRED'; end if;
  if op='device_approve' then
   t:=(p->>'step')::bigint;
   update xmood_access_v1.factors set last_step=t where uid=u and active and last_step<t;
   if not found then raise exception 'FACTOR_REPLAY'; end if;
   update xmood_access_v1.devices set status='approved' where uid=u and key_hash=p->>'targetKeyHash' and status='pending';
   if not found then raise exception 'DEVICE_REJECTED'; end if;
   if nullif(p->>'replaceKeyHash','') is not null then
    if p->>'replaceKeyHash'=p->>'targetKeyHash' then raise exception 'DEVICE_REJECTED'; end if;
    update xmood_access_v1.devices set status='revoked',revoked_at=now() where uid=u and key_hash=p->>'replaceKeyHash' and status='approved';
    if not found then raise exception 'DEVICE_REJECTED'; end if;
    update xmood_access_v1.sessions set revoked=true where uid=u and key_hash=p->>'replaceKeyHash';
   end if;
   insert into xmood_access_v1.audit(uid,event,key_hash) values(u,'device_approved',p->>'targetKeyHash');
   return '{"ok":true}';
  end if;
  if op='device_list' then return coalesce((select jsonb_agg(jsonb_build_object('keyHash',key_hash,'status',status,'createdAt',created_at)) from xmood_access_v1.devices where uid=u),'[]'::jsonb); end if;
  if p->>'targetKeyHash'=k then raise exception 'CANNOT_REVOKE_CURRENT_DEVICE'; end if;
  update xmood_access_v1.devices set status='revoked',revoked_at=now() where uid=u and key_hash=p->>'targetKeyHash' and status<>'revoked';
  if not found then raise exception 'DEVICE_REJECTED'; end if;
  update xmood_access_v1.sessions set revoked=true where uid=u and key_hash=p->>'targetKeyHash';
  insert into xmood_access_v1.audit(uid,event,key_hash) values(u,'device_revoked',p->>'targetKeyHash');
  return '{"ok":true}';
 elsif op='logout' then
  update xmood_access_v1.sessions set revoked=true where token_hash=p->>'tokenHash' and uid=u and key_hash=k;
  return '{"ok":true}';
 else raise exception 'UNKNOWN_OPERATION'; end if;
 insert into xmood_access_v1.sessions(token_hash,uid,key_hash,expires_at) values(p->>'tokenHash',u,k,exp);
 insert into xmood_access_v1.audit(uid,event,key_hash) values(u,op,k);
 return jsonb_build_object('uid',u,'personalId',a.personal_id,'kind',a.kind,'profile',a.profile,'expiresAt',exp);
end $$;
revoke all on function public.xmood_access_v1_op(text,jsonb) from public,anon,authenticated;
grant execute on function public.xmood_access_v1_op(text,jsonb) to service_role;
commit;
