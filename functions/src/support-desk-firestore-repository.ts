/**
 * Isolated, Firestore-shaped document repository for the Chapter 18 domain.
 *
 * NOT a live Firestore adapter, Firebase Admin initialization, callable, rule,
 * IAM grant or a provider admission. The ordinary Admin Firestore transaction
 * has no atomic trusted-wall-clock "must commit before" precondition. Do not
 * implement requireBefore using a pre-commit JavaScript timer: it can expire
 * after that check and before Firestore commits. The injected fixture driver
 * models the additional commit fence only for same-process tests.
 *
 * Canonical principal construction (verified login/guest/visitor credentials,
 * exact account identity, individual current desk delegation, sovereign MFA
 * and action proof, all in the transaction read set) has no accepted adapter
 * yet. The fixture-only principal document is NOT a proposed production
 * collection or source of authorization. Never provision it.
 */
import { randomUUID } from "node:crypto";
import { DESKS, type Principal, type SupportStore, type Desk } from "./support-desk-domain";
import { PLATFORM_ROLE_IDS, PLATFORM_ROLE_CAPACITY } from "./platform-role-identities";
type Transaction = Parameters<Parameters<SupportStore["transaction"]>[0]>[0];
type Ticket = Parameters<Transaction["createTicket"]>[0];
type Dedupe = Parameters<Transaction["createDedupe"]>[1];
type Audit = Parameters<Transaction["audit"]>[0];

const deny=():never=>{throw new Error("SUPPORT_REPOSITORY_DENIED");};
const id=(x:unknown):x is string=>typeof x==="string"&&/^[A-Za-z0-9_-]{16,128}$/.test(x);
const digest=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const temporal=(x:unknown):x is number=>Number.isSafeInteger(x)&&(x as number)>=0;
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const own=(x:object,k:string)=>Object.hasOwn(x,k);
const only=(x:Record<string,unknown>,required:string[],optional:string[]=[])=>required.every(k=>own(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));

/** Path shape is a local candidate only; no resources are created by this module. */
export const SUPPORT_REPOSITORY_PATHS=Object.freeze({
  // Synthetic only: MUST NOT be provisioned or used as a canonical authority.
  fixturePrincipal:"supportDeskFixturePrincipals",
  ticket:"supportDeskTickets",
  dedupe:"supportDeskTicketDedupe",
  auditSubcollection:"audit",
});
type Write = {kind:"create"|"replace";path:string;data:Record<string,unknown>};
export type IsolatedDocumentTransaction={
  get(path:string):Promise<unknown|null>;
  create(path:string,data:Record<string,unknown>):void;
  // Must reject replacing a missing/unread document, and compare the read
  // version atomically at commit. Never set()/upsert blindly.
  replaceRead(path:string,data:Record<string,unknown>):void;
  requireBefore(deadlineMs:number):void;
};
export type IsolatedDocumentDriver={
  kind:"same_process_isolated_fixture";
  // A serializable read set + conditional creates + commit-time expiry
  // must be indivisible. A failed/retried callback commits NONE of its writes.
  runFencedTransaction<T>(work:(tx:IsolatedDocumentTransaction)=>Promise<T>):Promise<T>;
};
function principal(raw:unknown,key:string):Principal|null {
  if (raw===null) return null;
  if (!record(raw)||!only(raw,["key","kind","verified","active","expiresAtMs"],["personalId","role","ordinal","grants","sovereignVerified"])||
      raw.key!==key||!id(raw.key)||raw.verified!==true||raw.active!==true||!temporal(raw.expiresAtMs)||
      !["visitor","guest","member","staff","owner"].includes(String(raw.kind))) return deny();
  const personalId=raw.personalId;
  const validPersonalId=typeof personalId==="string"&&/^[0-9]{3,30}$/.test(personalId)&&
    !/^0+$/.test(personalId)&&personalId.replace(/^0+/,"").padStart(3,"0")===personalId;
  if (raw.kind==="owner") {
    if (personalId!=="001"||raw.sovereignVerified!==true||own(raw,"role")||own(raw,"ordinal")||own(raw,"grants")) return deny();
  } else if (raw.kind==="staff") {
    if (!validPersonalId||personalId==="001"||own(raw,"sovereignVerified")||!Array.isArray(raw.grants)||
        raw.grants.length<1||raw.grants.length>DESKS.length) return deny();
    const seen=new Set<Desk>();
    for (const grant of raw.grants) {
      if (!record(grant)||!only(grant,["desk","preview","reply","manage"])||!DESKS.includes(grant.desk as Desk)||
          ["preview","reply","manage"].some(k=>typeof grant[k]!=="boolean")||seen.has(grant.desk as Desk)) return deny();
      seen.add(grant.desk as Desk);
    }
    const role=raw.role;
    if (role===PLATFORM_ROLE_IDS.mediaAdmin) {
      if (!Number.isSafeInteger(raw.ordinal)||(raw.ordinal as number)<1||
          (raw.ordinal as number)>PLATFORM_ROLE_CAPACITY.ad_general_supervisor!||
          [...seen].some(d=>d!=="ads"&&d!=="media_workspace")) return deny();
    } else if (role===PLATFORM_ROLE_IDS.admin) {
      if (own(raw,"ordinal")&&(!Number.isSafeInteger(raw.ordinal)||(raw.ordinal as number)<1)) return deny();
      if ([...seen].some(d=>d!=="general")) return deny();
    } else if (role==="Digital Technology Admin") {
      // Formal constitutional label in synthetic records only; no invented
      // production role ID. Production registry and grant catalog absent.
      if (own(raw,"ordinal")||[...seen].some(d=>d!=="digital_technology")) return deny();
    } else return deny();
  } else if (own(raw,"role")||own(raw,"ordinal")||own(raw,"grants")||own(raw,"sovereignVerified")||
      (own(raw,"personalId")&&(!validPersonalId||personalId==="001"))||
      ((raw.kind==="guest"||raw.kind==="visitor")&&own(raw,"personalId"))) return deny();
  return structuredClone(raw) as Principal;
}
function auditRecord(raw:Audit):Record<string,unknown> {
  const clean=Object.fromEntries(Object.entries(raw).filter(([,v])=>v!==undefined));
  if (!only(clean,["ticketId","actor","action","at"],["before","after","reason","previousAssignee","nextAssignee"])||
      !id(clean.ticketId)||!id(clean.actor)||!temporal(clean.at)||typeof clean.action!=="string"||
      !/^[a-z_]{1,48}$/.test(clean.action)||
      (own(clean,"reason")&&(typeof clean.reason!=="string"||clean.reason.length>500))||
      ["previousAssignee","nextAssignee"].some(k=>own(clean,k)&&!id(clean[k]))) return deny();
  return clean;
}
function path(collection:string,key:string,hashKey=false) {
  if (!(hashKey?digest(key):id(key))) return deny();
  return collection+"/"+key;
}
function toRecord(value:object):Record<string,unknown> {
  // A Firestore document must not contain undefined; domain ticket/dedupe
  // payloads are explicit, bounded and contain no SDK sentinel values.
  const snapshot=structuredClone(value);
  if (!record(snapshot)||JSON.stringify(snapshot).length>2000000) return deny();
  return snapshot;
}

export function createIsolatedFirestoreSupportStore(options?:{
  mode:string;driver:IsolatedDocumentDriver;
}):SupportStore {
  // No factory for official/live provider access. A Firebase SDK object must
  // never qualify merely because it has get(), create(), runTransaction().
  if (!options||options.mode!=="isolated_test"||options.driver?.kind!=="same_process_isolated_fixture"||
      typeof options.driver.runFencedTransaction!=="function") return deny();
  const driver=options.driver;
  return {transaction<T>(work:(tx:Transaction)=>Promise<T>):Promise<T> {
    const operationId=randomUUID();
    return driver.runFencedTransaction(async raw=>{
      if (!raw||typeof raw.get!=="function"||typeof raw.create!=="function"||
          typeof raw.replaceRead!=="function"||typeof raw.requireBefore!=="function") return deny();
      const writes:Write[]=[];
      const readTickets=new Set<string>();
      const writtenPaths=new Set<string>();
      let deadline=Number.MAX_SAFE_INTEGER;
      let auditSequence=0;
      const queue=(kind:Write["kind"],p:string,data:Record<string,unknown>)=>{
        if(writtenPaths.has(p)||writes.length>=16) return deny();
        writtenPaths.add(p);writes.push({kind,path:p,data});
      };
      const tx:Transaction={
        principal:async key=>principal(await raw.get(path(SUPPORT_REPOSITORY_PATHS.fixturePrincipal,key)),key),
        ticket:async key=>{
          const p=path(SUPPORT_REPOSITORY_PATHS.ticket,key);
          const data=await raw.get(p);
          if (data===null) return null;
          if (!record(data)||data.id!==key) return deny();
          readTickets.add(p);
          // Full envelope/message bounded validation is also performed by the
          // domain on every read before any projection or mutation.
          return structuredClone(data) as Ticket;
        },
        dedupe:async key=>{
          const data=await raw.get(path(SUPPORT_REPOSITORY_PATHS.dedupe,key,true));
          if(data===null)return null;
          if (!record(data)||!only(data,["ticketId","inputDigest"])||!id(data.ticketId)||!digest(data.inputDigest))return deny();
          return {ticketId:data.ticketId,inputDigest:data.inputDigest};
        },
        createTicket:t=>queue("create",path(SUPPORT_REPOSITORY_PATHS.ticket,t.id),toRecord(t)),
        saveTicket:t=>{
          const p=path(SUPPORT_REPOSITORY_PATHS.ticket,t.id);
          if(!readTickets.has(p))return deny();
          queue("replace",p,toRecord(t));
        },
        createDedupe:(key,d)=>{
          if(!id(d.ticketId)||!digest(d.inputDigest))return deny();
          queue("create",path(SUPPORT_REPOSITORY_PATHS.dedupe,key,true),toRecord(d));
        },
        audit:event=>{
          const data=auditRecord(event);
          queue("create",path(SUPPORT_REPOSITORY_PATHS.ticket,event.ticketId)+"/"+
            SUPPORT_REPOSITORY_PATHS.auditSubcollection+"/"+operationId+"_"+(++auditSequence),data);
        },
        requireBefore:t=>{
          if(!temporal(t)||t===0)return deny();
          deadline=Math.min(deadline,t);
          raw.requireBefore(deadline);
        },
      };
      const result=await work(tx);
      if(deadline===Number.MAX_SAFE_INTEGER)return deny();
      // Firestore SDK semantics require ALL reads before writes. Buffer all
      // candidate writes and flush only after the domain has passed all of
      // its awaited authority checks. The injected driver is still solely
      // responsible for version and deadline validation at atomic commit.
      for(const w of writes) {
        if(w.kind==="create")raw.create(w.path,w.data);
        else raw.replaceRead(w.path,w.data);
      }
      return result;
    });
  }};
}
