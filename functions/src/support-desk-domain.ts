/**
 * Constitutional Ch18 local support domain. NOT an exported callable or
 * production admission. The adapter must supply verified principals, fresh
 * grants, a trusted clock, server-generated ticket IDs and SERIALIZABLE
 * transaction semantics. All versions read (especially role, grant, account
 * and sovereign-session records) must belong to the same serializable read
 * set and conflict/retry or abort upon revocation. A fresh grant alone is not
 * a commit guarantee. The adapter MUST enforce the earliest principal expiry
 * atomically at commit; no existing Firestore adapter here proves that.
 * Never accept these objects from request.data.
 * No general/user-private messaging, payment, contract, punishment or
 * database privileges are exposed by this module.
 */
export const DESKS = ["general", "ads", "media_workspace", "digital_technology"] as const;
export type Desk = typeof DESKS[number];
export type Status = "received" | "waiting" | "assigned" | "processing" |
  "information_requested" | "escalated" | "transferred" | "resolved" | "closed";
export type Channel = "service" | "sovereign_customer";
// platform-role-identities.ts declares mediaAdmin = "ad_general_supervisor";
// platformRoleDisplayLabel maps it to "Media Admin 1..5", capacity 5. This
// legacy storage ID is NOT authorization; a fresh desk grant is mandatory.
// Digital role's adapter must
// establish the approved formal role, rather than invent a production role ID.
type StaffRole = "platform_admin" | "ad_general_supervisor" | "Digital Technology Admin";
type Grant = { desk: Desk; preview: boolean; reply: boolean; manage: boolean };
export type Principal = {
  key: string; kind: "visitor" | "guest" | "member" | "staff" | "owner";
  verified: boolean; active: boolean; expiresAtMs: number;
  personalId?: string; role?: StaffRole; ordinal?: number;
  grants?: readonly Grant[]; sovereignVerified?: boolean;
};
type Message = { id: string; author: string; role: "customer" | "staff" | "owner"; body: string; at: number };
type Ticket = {
  id: string; customer: string; desk: Desk; category: string; subject: string;
  priority: "normal" | "urgent"; status: Status; createdAt: number;
  assignee: string | null; service: readonly Message[]; sovereign_customer: readonly Message[];
};
type Audit = { ticketId: string; actor: string; action: string; at: number; before?: Status; after?: Status; reason?: string; previousAssignee?: string; nextAssignee?: string };
type Transaction = {
  principal(key: string): Promise<Principal | null>;
  ticket(id: string): Promise<Ticket | null>;
  dedupe(key: string): Promise<{ ticketId: string; inputDigest: string } | null>;
  createTicket(ticket: Ticket): void;
  saveTicket(ticket: Ticket): void;
  createDedupe(key: string, value: { ticketId: string; inputDigest: string }): void;
  audit(event: Audit): void;
  // Lower (never extend) the transaction commit deadline. The adapter must
  // atomically refuse commit when trusted time is >= this deadline, including
  // an otherwise read-only transaction. Failure must roll back all writes.
  requireBefore(deadlineMs: number): void;
};
export type SupportStore = { transaction<T>(callback: (tx: Transaction) => Promise<T>): Promise<T> };
export type TrustedRuntime = {
  store: SupportStore; now: () => number;
  newTicketId: () => string;
  // Must implement collision-resistant digest over UTF-8 input.
  digest: (input: string) => string;
};
const deny = (): never => { throw Error("SUPPORT_ACCESS_DENIED"); };
const invalid = (): never => { throw Error("SUPPORT_INVALID_INPUT"); };
const capacity = (): never => { throw Error("SUPPORT_MESSAGE_CAPACITY_REACHED"); };
// Temporary local embedded representation: independent limits reserve space
// for the sovereign-customer channel even if the service channel is full.
// 64 * 4000 UTF-8 bytes + bounded ASCII IDs and bounded envelope is well
// below Firestore's 1 MiB per-document limit. Migration is required BEFORE
// public activation: append messages as immutable channel-scoped subdocuments
// with transactional sequence/idempotency and cursor pagination, copying
// and verifying every existing message; never delete/truncate history to fit.
export const SUPPORT_MESSAGE_LIMITS = Object.freeze({perChannel:32, bodyUtf8Bytes:4000});
const bytes = (value:string)=>new TextEncoder().encode(value).length;
function bodyText(value:unknown):string {
  const body=bounded(value,1,SUPPORT_MESSAGE_LIMITS.bodyUtf8Bytes);
  if (bytes(body)>SUPPORT_MESSAGE_LIMITS.bodyUtf8Bytes) return invalid();
  return body;
}
function assertEmbedded(t:Ticket) {
  // Reject unreviewed persisted fields rather than spreading arbitrarily
  // large documents back into a write.
  const ticketKeys=["id","customer","desk","category","subject","priority","status","createdAt","assignee","service","sovereign_customer"];
  if (Object.keys(t).length!==ticketKeys.length||ticketKeys.some(k=>!Object.hasOwn(t,k))||
      !idOk(t.id)||!idOk(t.customer)||!isDesk(t.desk)||!categories.some(c=>c===t.category)||
      typeof t.subject!=="string"||t.subject.length>200||
      !["normal","urgent"].includes(t.priority)||!Object.hasOwn(edges,t.status)||
      !Number.isSafeInteger(t.createdAt)||t.createdAt<0||
      (t.assignee!==null&&!idOk(t.assignee))) return deny();
  for (const channel of ["service","sovereign_customer"] as const) {
    if (!Array.isArray(t[channel]) || t[channel].length>SUPPORT_MESSAGE_LIMITS.perChannel) return capacity();
    for (const m of t[channel]) {
      if (!m||Object.keys(m).length!==5||!["id","author","role","body","at"].every(k=>Object.hasOwn(m,k))||
          !idOk(m.id)||!idOk(m.author)||typeof m.body!=="string"||
          bytes(m.body)>SUPPORT_MESSAGE_LIMITS.bodyUtf8Bytes||
          !["customer","staff","owner"].includes(m.role)||
          !Number.isSafeInteger(m.at)||m.at<0) return deny();
    }
  }
}
const idOk = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{16,128}$/.test(v);
function bounded(v: unknown, min: number, max: number): string {
  if (typeof v !== "string") return invalid();
  const s = v.trim();
  if (s.length < min || s.length > max) return invalid();
  return s;
}
function exact(v: unknown, keys: string[]): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return invalid();
  const data = v as Record<string, unknown>;
  if (Object.keys(data).length !== keys.length || keys.some(k => !Object.prototype.hasOwnProperty.call(data,k))) return invalid();
  return data;
}
const categories = ["general_inquiry","technical_issue","complaint","safety_report","account_security","appeal","service_inquiry"] as const;
const isDesk = (v: unknown): v is Desk => DESKS.some(d=>d===v);
const isChannel = (v: unknown): v is Channel => v==="service" || v==="sovereign_customer";
const isCustomer = (p: Principal) => ["visitor","guest","member"].includes(p.kind);
const isOwner = (p: Principal) => p.kind==="owner" && p.personalId==="001" && p.sovereignVerified===true;
function permits(p: Principal, desk: Desk, permission: "preview" | "reply" | "manage"): boolean {
  if (p.kind!=="staff" || !p.personalId || !/^[0-9]{3,30}$/.test(p.personalId) || /^0+$/.test(p.personalId) || p.personalId.replace(/^0+/,"").padStart(3,"0")!==p.personalId || p.personalId==="001") return false;
  const roleOk = desk==="general" ? p.role==="platform_admin" :
    desk==="digital_technology" ? p.role==="Digital Technology Admin" :
    p.role==="ad_general_supervisor" && Number.isSafeInteger(p.ordinal) && p.ordinal!>=1 && p.ordinal!<=5;
  return roleOk && p.grants?.some(g=>g.desk===desk && g[permission]===true)===true;
}
const edges: Readonly<Record<Status,readonly Status[]>> = {
  received:["waiting"], waiting:["escalated"], assigned:["processing","information_requested","escalated","resolved"],
  processing:["information_requested","escalated","resolved"],
  information_requested:["processing","escalated","resolved"], escalated:["processing","information_requested","resolved"],
  transferred:["processing","information_requested","escalated","resolved"], resolved:["closed","processing"], closed:[],
};
export function createSupportDesk(runtime: TrustedRuntime) {
  function clock(deadline=Number.MAX_SAFE_INTEGER):number {
    const now=runtime.now();
    if (!Number.isSafeInteger(now)||now<0||now>=deadline) return deny();
    return now;
  }
  function valid(p:Principal|null,key:string,now:number):p is Principal {
    return !!p && p.key===key && p.verified===true && p.active===true &&
      Number.isSafeInteger(p.expiresAtMs) && p.expiresAtMs>now;
  }
  type Fresh = () => Promise<number>;
  function run<T>(actorKey: string, action: (tx: Transaction,p:Principal,fresh:Fresh)=>Promise<T>) {
    if (!idOk(actorKey)) return deny();
    let deadline=Number.MAX_SAFE_INTEGER;
    return runtime.store.transaction(async tx=>{
      clock();
      // No unguarded adapter is admissible, even for an idempotent replay.
      if (typeof tx.requireBefore!=="function") return deny();
      const principal=await tx.principal(actorKey);
      if (!valid(principal,actorKey,clock())) return deny();
      const p=structuredClone(principal);
      deadline=p.expiresAtMs;
      tx.requireBefore(deadline);
      // Exact trusted fields, not mutable client input. Read again following
      // awaited ticket/dedupe reads; a real serializable adapter must also
      // validate read versions atomically on commit.
      const snapshot=JSON.stringify(p);
      const fresh:Fresh=async()=>{
        clock(deadline);
        const latest=await tx.principal(actorKey);
        const now=clock(deadline);
        if (!valid(latest,actorKey,now)||JSON.stringify(latest)!==snapshot) return deny();
        return now;
      };
      return action(tx,p,fresh);
    }).then(result=>{
      // Expiry after an otherwise lawful commit must not expose stale results.
      // Retries following an ambiguous response use the same idempotency key.
      clock(deadline);
      return result;
    });
  }
  async function get(tx:Transaction,id:unknown,fresh:Fresh) {
    if (!idOk(id)) return invalid();
    await fresh();
    const ticket=await tx.ticket(id);
    await fresh();
    if (!ticket || ticket.id!==id) return deny();
    assertEmbedded(ticket);
    return ticket;
  }
  const customerOwns=(p:Principal,t:Ticket)=>isCustomer(p)&&p.key===t.customer;
  const staffOwns=(p:Principal,t:Ticket,op:"preview"|"reply"|"manage")=>t.assignee===p.key&&permits(p,t.desk,op);
  function audit(tx:Transaction,t:Ticket,p:Principal,at:number,action:string,before?:Status,after?:Status,reason?:string) {
    tx.audit({ticketId:t.id,actor:p.key,at,action,before,after,reason});
  }
  return {
    create(actorKey:string, input:unknown) {
      const d=exact(input,["desk","category","subject","message","priority","requestId"]);
      if (!isDesk(d.desk) || !idOk(d.requestId) || (d.priority!=="normal"&&d.priority!=="urgent")) return invalid();
      const desk=d.desk, category=bounded(d.category,2,80), subject=bounded(d.subject,3,200),
        body=bodyText(d.message), priority=d.priority;
      if (!categories.some(c=>c===category)) return invalid();
      const key=runtime.digest(JSON.stringify([actorKey,d.requestId]));
      const digest=runtime.digest(JSON.stringify([desk,category,subject,body,priority]));
      return run(actorKey,async(tx,p,fresh)=>{
        if (!isCustomer(p) || (p.kind!=="member"&&desk!=="general")) return deny();
        await fresh();
        const prior=await tx.dedupe(key);
        await fresh();
        if (prior) {
          if (prior.inputDigest!==digest) return invalid();
          const t=await get(tx,prior.ticketId,fresh);
          if (!customerOwns(p,t)) return deny();
          await fresh();
          return {id:t.id,status:t.status};
        }
        const now=await fresh();
        const id=runtime.newTicketId();
        clock(p.expiresAtMs);
        if (!idOk(id)) return invalid();
        const t:Ticket={id,customer:p.key,desk,category,subject,priority,
          status:"waiting",createdAt:now,assignee:null,
          service:[{id:d.requestId as string,author:p.key,role:"customer",body,at:now}],sovereign_customer:[]};
        tx.createTicket(t); tx.createDedupe(key,{ticketId:id,inputDigest:digest});
        audit(tx,t,p,now,"created",undefined,"received"); audit(tx,t,p,now,"queued","received","waiting");
        return {id,status:t.status};
      });
    },
    preview(actorKey:string,id:unknown) {
      return run(actorKey,async(tx,p,fresh)=>{
        const t=await get(tx,id,fresh);
        if (t.assignee!==null || !["waiting","escalated"].includes(t.status) || !permits(p,t.desk,"preview")) return deny();
        const now=await fresh();
        audit(tx,t,p,now,"queue_preview");
        // No customer identity, subject, body, internal audit or attachment in a queue preview.
        return {id:t.id,desk:t.desk,category:t.category,priority:t.priority,status:t.status,createdAt:t.createdAt};
      });
    },
    read(actorKey:string,id:unknown,channel:unknown) {
      if (!isChannel(channel)) return invalid();
      return run(actorKey,async(tx,p,fresh)=>{
        const t=await get(tx,id,fresh);
        if (!(customerOwns(p,t)||isOwner(p)||(channel==="service"&&staffOwns(p,t,"preview")))) return deny();
        const now=await fresh();
        audit(tx,t,p,now,"read_"+channel);
        return {id:t.id,desk:t.desk,subject:t.subject,status:t.status,
          messages:t[channel].map(({id,role,body,at})=>({id,role,body,at}))};
      });
    },
    reply(actorKey:string, input:unknown) {
      const d=exact(input,["ticketId","channel","messageId","message"]);
      if (!isChannel(d.channel)||!idOk(d.messageId)) return invalid();
      const channel=d.channel, messageId=d.messageId, body=bodyText(d.message);
      return run(actorKey,async(tx,p,fresh)=>{
        const t=await get(tx,d.ticketId,fresh);
        const customer=customerOwns(p,t), owner=isOwner(p);
        const canClaim=channel==="service" && t.assignee===null && ["waiting","escalated"].includes(t.status) && permits(p,t.desk,"reply");
        if (!(customer||owner||canClaim||(channel==="service"&&staffOwns(p,t,"reply")))) return deny();
        const existing=t[channel].find(m=>m.id===messageId);
        if (existing) {
          if (existing.author!==p.key || existing.body!==body) return invalid();
          await fresh();
          return {id:t.id,status:t.status};
        }
        if (t.status==="closed" || t.status==="resolved") return deny();
        if (t[channel].length>=SUPPORT_MESSAGE_LIMITS.perChannel) return capacity();
        const now=await fresh();
        const next:Ticket={...t, [channel]:[...t[channel],{id:messageId,author:p.key,
          body,at:now,role:customer?"customer":owner?"owner":"staff"}]};
        if (canClaim) { next.assignee=p.key;next.status="assigned";
          audit(tx,t,p,now,"first_agent_reply_claim",t.status,"assigned"); }
        tx.saveTicket(next); audit(tx,next,p,now,"reply_"+channel);
        return {id:t.id,status:next.status};
      });
    },
    transition(actorKey:string,input:unknown) {
      const d=exact(input,["ticketId","nextStatus","reason"]);
      const reason=bounded(d.reason,5,500);
      return run(actorKey,async(tx,p,fresh)=>{
        const t=await get(tx,d.ticketId,fresh);
        if (!(isOwner(p)||staffOwns(p,t,"manage"))) return deny();
        if (typeof d.nextStatus!=="string"||!edges[t.status].includes(d.nextStatus as Status)) return invalid();
        const next=d.nextStatus as Status;
        if (!t.assignee && !["waiting","escalated"].includes(next) && !isOwner(p)) return deny();
        const now=await fresh();
        tx.saveTicket({...t,status:next}); audit(tx,t,p,now,"status_transition",t.status,next,reason);
        return {id:t.id,status:next};
      });
    },
    // Only the verified sovereign owner may transfer an open assignment; the
    // target must have fresh desk permissions at transaction time. No client
    // may use this to add a parallel service conversation.
    reassign(actorKey:string,input:unknown) {
      const d=exact(input,["ticketId","targetKey","reason"]);
      if (!idOk(d.targetKey)) return invalid();
      const reason=bounded(d.reason,5,500);
      return run(actorKey,async(tx,p,fresh)=>{
        const t=await get(tx,d.ticketId,fresh);
        if (!isOwner(p)||!t.assignee||["resolved","closed"].includes(t.status)||t.assignee===d.targetKey) return deny();
        await fresh();
        const target=await tx.principal(d.targetKey as string);
        const now=await fresh();
        if (!valid(target,d.targetKey as string,now) || !permits(target,t.desk,"reply")) return deny();
        tx.requireBefore(target.expiresAtMs);
        clock(Math.min(p.expiresAtMs,target.expiresAtMs));
        tx.saveTicket({...t,assignee:target.key,status:"transferred"});
        tx.audit({ticketId:t.id,actor:p.key,at:now,action:"reassigned",before:t.status,after:"transferred",reason,previousAssignee:t.assignee,nextAssignee:target.key});
        return {id:t.id,status:"transferred"};
      });
    },
  };
}
