begin;
create table xmood_access_v1.support_tickets (
 id uuid primary key default gen_random_uuid(), uid text not null, key_hash text not null,
 category text not null check(category in ('technical','complaint')),
 message text not null check(char_length(message) between 10 and 2000),
 reply text check(reply is null or char_length(reply) between 2 and 2000),
 created_at timestamptz not null default now(), replied_at timestamptz
);
create index on xmood_access_v1.support_tickets(uid,created_at);
alter table xmood_access_v1.support_tickets enable row level security;
revoke all on xmood_access_v1.support_tickets from public,anon,authenticated;
create function public.xmood_support_v1_op(op text,p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,xmood_access_v1 as $$
declare u text:=p->>'uid'; k text:=p->>'keyHash'; m text:=p->>'message'; t text:=p->>'category'; r jsonb;
begin
 if u is null or length(u) not between 1 and 128 or k is null or k !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_IDENTITY'; end if;
 if op='submit' then
  if t not in ('technical','complaint') or m is null or char_length(m) not between 10 and 2000 then raise exception 'PROFILE_INVALID'; end if;
  perform pg_advisory_xact_lock(71409203);
  if (select count(*) from xmood_access_v1.support_tickets where created_at>now()-interval '1 hour')>=100 or
     (select count(*) from xmood_access_v1.support_tickets where (uid=u or key_hash=k) and created_at>now()-interval '10 minutes')>=3
   then raise exception 'RATE_LIMIT'; end if;
  insert into xmood_access_v1.support_tickets(uid,key_hash,category,message) values(u,k,t,m) returning to_jsonb(support_tickets.id) into r;
  return jsonb_build_object('id',r);
 elsif op='mine' then
  return coalesce((select jsonb_agg(to_jsonb(x)) from
   (select id,category,message,reply,created_at,replied_at from xmood_access_v1.support_tickets
     where uid=u and key_hash=k order by created_at desc limit 20) x),'[]'::jsonb);
 elsif op='list' then
  insert into xmood_access_v1.audit(uid,event,key_hash) values(u,'support_list',k);
  return coalesce((select jsonb_agg(to_jsonb(x)) from
   (select id,category,message,reply,created_at,replied_at from xmood_access_v1.support_tickets order by created_at desc limit 20) x),'[]'::jsonb);
 elsif op='reply' then
  if m is null or char_length(m) not between 2 and 2000 then raise exception 'PROFILE_INVALID'; end if;
  update xmood_access_v1.support_tickets set reply=m,replied_at=now() where id=(p->>'id')::uuid and reply is null;
  if not found then raise exception 'ACCOUNT_REJECTED'; end if;
  insert into xmood_access_v1.audit(uid,event,key_hash) values(u,'support_reply',k);
  return '{"ok":true}';
 end if;
 raise exception 'UNKNOWN_OPERATION';
end $$;
revoke all on function public.xmood_support_v1_op(text,jsonb) from public,anon,authenticated;
grant execute on function public.xmood_support_v1_op(text,jsonb) to service_role;
commit;
