begin;
create function public.xmood_owner_v1_op(op text,p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,xmood_access_v1 as $$
declare u text:=p->>'uid'; k text:=p->>'keyHash'; target text:=p->>'targetUid'; st text:=p->>'status'; r jsonb;
begin
 if u is null or length(u) not between 1 and 128 or k is null or k !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_IDENTITY'; end if;
 if op='members' then
  insert into xmood_access_v1.audit(uid,event,key_hash) values(u,'owner_member_list',k);
  return coalesce((select jsonb_agg(to_jsonb(x)) from
   (select uid,personal_id,kind,status,profile->>'username' as username from xmood_access_v1.principals
    where kind='member' order by personal_id desc limit 50) x),'[]'::jsonb);
 elsif op='member_status' then
  if st not in ('active','suspended') or target is null then raise exception 'PROFILE_INVALID'; end if;
  update xmood_access_v1.principals set status=st where uid=target and kind='member';
  if not found then raise exception 'ACCOUNT_REJECTED'; end if;
  if st='suspended' then update xmood_access_v1.sessions set revoked=true where uid=target; end if;
  insert into xmood_access_v1.audit(uid,event,key_hash) values(u,'member_status_'||st,k);
  return '{"ok":true}';
 end if;
 raise exception 'UNKNOWN_OPERATION';
end $$;
revoke all on function public.xmood_owner_v1_op(text,jsonb) from public,anon,authenticated;
grant execute on function public.xmood_owner_v1_op(text,jsonb) to service_role;
commit;
