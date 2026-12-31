begin;
do $$
declare r jsonb; denied boolean; k text:=repeat('a',64); h text:=repeat('b',64);
 j jsonb:='{"kty":"EC","crv":"P-256","x":"test","y":"test"}';
begin
 if has_function_privilege('anon','public.xmood_access_v1_op(text,jsonb)','execute') or
    has_function_privilege('authenticated','public.xmood_access_v1_op(text,jsonb)','execute') then
  raise exception 'RPC_PUBLIC';
 end if;
 insert into xmood_access_v1.policy values(true,'owner-test','owner@example.org');
 r:=public.xmood_access_v1_op('member_session',jsonb_build_object('uid','member-test','keyHash',k,'jwk',j,
  'email','member@example.org','consent',true,'profile','{}'::jsonb,'tokenHash',h));
 if r->>'kind'<>'member' or (r->>'personalId')::bigint<>2 then raise exception 'MEMBER_ALLOCATION'; end if;
 r:=public.xmood_access_v1_op('guest_session',jsonb_build_object('uid','guest-test','keyHash',repeat('c',64),'jwk',j,
  'consent',true,'profile','{}'::jsonb,'tokenHash',repeat('d',64)));
 if r->>'kind'<>'guest' or (r->>'personalId')::bigint<>3 then raise exception 'GUEST_ALLOCATION'; end if;
 r:=public.xmood_access_v1_op('owner_pending',jsonb_build_object('uid','owner-test','keyHash',repeat('e',64),'jwk',j,'email','owner@example.org'));
 denied:=false;
 begin
  perform public.xmood_access_v1_op('owner_session',jsonb_build_object('uid','owner-test','keyHash',repeat('e',64),'email','owner@example.org','step',1,'tokenHash',repeat('f',64)));
 exception when others then denied:=true; end;
 if not denied then raise exception 'UNAPPROVED_OWNER'; end if;
 update xmood_access_v1.devices set status='approved' where uid='owner-test';
 insert into xmood_access_v1.principals(uid,personal_id,kind,email) values('owner-test',1,'owner','owner@example.org');
 insert into xmood_access_v1.factors(uid,cipher) values('owner-test','{}');
 r:=public.xmood_access_v1_op('owner_session',jsonb_build_object('uid','owner-test','keyHash',repeat('e',64),'email','owner@example.org','step',1,'tokenHash',repeat('f',64)));
 if r->>'kind'<>'owner' or (r->>'personalId')::bigint<>1 then raise exception 'OWNER_SESSION'; end if;
 denied:=false;
 begin
  perform public.xmood_access_v1_op('owner_session',jsonb_build_object('uid','owner-test','keyHash',repeat('e',64),'email','owner@example.org','step',1,'tokenHash',repeat('1',64)));
 exception when others then denied:=true; end;
 if not denied then raise exception 'TOTP_REPLAY'; end if;
end $$;
rollback;
