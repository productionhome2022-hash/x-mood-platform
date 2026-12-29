import { createHash } from "node:crypto";

export const SUPPLEMENTAL_PROTOCOL = "supplemental-server-v1";
export const SUPPLEMENTAL_BACKEND = "supplemental-supabase";
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const MAX = 6_000_000;
const DENIED = "SUPPLEMENTAL_MEDIA_ROUTE_UNAVAILABLE";
function fail(): never { throw new Error(DENIED); }
const isId = (v: unknown): v is string => typeof v === "string" && ID.test(v);
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const integer = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const mimeCategories: Readonly<Record<string, "image" | "audio" | "video">> = Object.freeze({
  "image/jpeg": "image", "image/png": "image", "image/webp": "image",
  "audio/webm": "audio", "audio/ogg": "audio", "video/mp4": "video", "video/webm": "video",
});
type SourceRecord = Record<string, unknown>;
export type SupplementalScope = "direct" | "room";
export interface SupplementalCaller {
  uid: string;
  token: SourceRecord;
  appId: string;
  request: unknown; // original verified Functions request, never persisted
}
export interface SupplementalIntent {
  scope: SupplementalScope;
  target: string;
  messageId: string;
  purpose: "chat" | "room";
  contentType: string;
  bytes: number;
  operationId: string;
}
export interface SupplementalAsset {
  mediaId: string;
  objectId: string;
  ownerUid: string;
  scope: SupplementalScope;
  target: string;
  messageId: string;
}
export interface SupplementalArtifact {
  provider: "supabase";
  mediaId: string;
  objectId: string;
  generation: string;
  sha256: string;
  contentType: string;
  category: "image" | "audio" | "video";
  safeBytesVerified: true;
  currentAuthorizationVerified: true;
}
export interface SupplementalSend extends SupplementalAsset {
  sentAtMs: number;
  deleteByMs: number;
  retentionMode?: unknown;
  firstMessageAtMs?: number;
}
export interface SupplementalServerAdapter {
  verifyRuntimeBinding(): Promise<{
    projectId: string; projectNumber: string; provider: string; protocol: string;
    verified: boolean; serverOnly: boolean; providerAccepted: boolean;
    authorityAccepted: boolean; scannerAccepted: boolean; retentionAccepted: boolean;
    quotaAccepted: boolean; clientProtocolAccepted: boolean; evidenceRef: string;
    checkedAtMs: number; expiresAtMs: number;
  }>;
  createIntent(caller: SupplementalCaller, intent: SupplementalIntent): Promise<unknown>;
  finalizeBytes(caller: SupplementalCaller, asset: SupplementalAsset, operationId: string, body: Buffer): Promise<unknown>;
  inspectSendable(caller: SupplementalCaller, asset: SupplementalAsset): Promise<unknown>;
  bindSuccessfulSendInTransaction(tx: FirebaseFirestore.Transaction, caller: SupplementalCaller, plan: SupplementalSend): Promise<number>;
  readAttachment(caller: SupplementalCaller, asset: SupplementalAsset, operationId: string,
    canonicalDeleteByMs: number, mediaSaver: boolean): Promise<unknown>;
  tombstoneInTransaction(tx: FirebaseFirestore.Transaction, asset: {mediaId: string;objectId: string;ownerUid: string;purpose: "chat" | "room"}): Promise<void>;
}
// Explicit internal assembly only: not a callable, environment switch,
// synthetic entitlement or API key. Production has no installed adapter.
let bound: SupplementalServerAdapter | null = null;
export function bindSupplementalServerAdapter(adapter: SupplementalServerAdapter): void {
  if (bound || !adapter || ![
    adapter.verifyRuntimeBinding, adapter.createIntent, adapter.finalizeBytes, adapter.inspectSendable,
    adapter.bindSuccessfulSendInTransaction, adapter.readAttachment, adapter.tombstoneInTransaction,
  ].every(fn => typeof fn === "function")) fail();
  bound = Object.freeze(adapter);
}
export function isSupplementalAsset(asset: SourceRecord): boolean {
  return asset.storageBackend === SUPPLEMENTAL_BACKEND;
}
export function supplementalProtocol(data: SourceRecord): boolean {
  if (data.uploadProtocol === undefined || data.uploadProtocol === null) return false;
  if (data.uploadProtocol !== SUPPLEMENTAL_PROTOCOL) fail();
  return true;
}
export function verifiedSupplementalCaller(request: {
  auth?: {uid?: string;token?: unknown} | null;
  app?: {appId?: string} | null;
}): SupplementalCaller {
  const uid=request.auth?.uid, token=request.auth?.token as SourceRecord | undefined;
  const firebase=token?.firebase as SourceRecord | undefined;
  if (!isId(uid) || !token || token.email_verified !== true ||
      !['google.com','password'].includes(String(firebase?.sign_in_provider)) || request.app?.appId !== "1:697303475139:web:8869603bda6f1a3c3ed376") fail();
  // Functions has verified Auth/App Check before this check; independently
  // accepted adapter still verifies device, nonce, membership and scope.
  return {uid,token,appId:request.app!.appId!,request};
}
export function supplementalAssetBinding(asset: SourceRecord, mediaId: string, scope: SupplementalScope,
    target: string, messageId: string): SupplementalAsset {
  if (!isSupplementalAsset(asset) || !isUuid(mediaId) || !isUuid(asset.supplementalObjectId) ||
      !isId(asset.ownerUid) || !isId(target) || !HEX64.test(messageId) ||
      asset.mediaPurpose !== (scope === "direct" ? "chat" : "room") ||
      asset.objectPath != null ||
      asset.supplementalScope !== scope || asset.supplementalTarget !== target ||
      asset.supplementalMessageId !== messageId) fail();
  return {mediaId,objectId:asset.supplementalObjectId,ownerUid:asset.ownerUid,scope,target,messageId};
}
function artifact(value: unknown, asset: SupplementalAsset): SupplementalArtifact {
  const a=value as SourceRecord;
  if (!a || a.provider !== "supabase" || a.mediaId !== asset.mediaId || a.objectId !== asset.objectId ||
      typeof a.generation !== "string" || !/^"[A-Za-z0-9_-]{1,128}"$/.test(a.generation) ||
      typeof a.sha256 !== "string" || !HEX64.test(a.sha256) ||
      typeof a.contentType !== "string" || mimeCategories[a.contentType] !== a.category ||
      a.safeBytesVerified !== true || a.currentAuthorizationVerified !== true) fail();
  return {provider:"supabase",mediaId:asset.mediaId,objectId:asset.objectId,
    generation:a.generation as string,sha256:a.sha256 as string,contentType:a.contentType as string,
    category:a.category as SupplementalArtifact["category"],safeBytesVerified:true,currentAuthorizationVerified:true};
}
export function createSupplementalRoute(adapter: SupplementalServerAdapter | null, now=Date.now) {
  let readyUntil=0;
  async function ready(): Promise<SupplementalServerAdapter> {
    if (!adapter) fail();
    const proof=await adapter.verifyRuntimeBinding(), at=now();
    if (!proof || proof.projectId!=="mawda-app-2026" || proof.projectNumber!=="697303475139" ||
        proof.provider!=="supabase" || proof.protocol!==SUPPLEMENTAL_PROTOCOL ||
        ![proof.verified,proof.serverOnly,proof.providerAccepted,proof.authorityAccepted,proof.scannerAccepted,
          proof.retentionAccepted,proof.quotaAccepted,proof.clientProtocolAccepted].every(v=>v===true) ||
        !isId(proof.evidenceRef) || !integer(proof.checkedAtMs) || proof.checkedAtMs>at ||
        at-proof.checkedAtMs>30_000 || !integer(proof.expiresAtMs) ||
        proof.expiresAtMs<=at || proof.expiresAtMs-proof.checkedAtMs>30_000) fail();
    readyUntil=proof.expiresAtMs;
    return adapter;
  }
  return Object.freeze({
    async intent(caller: SupplementalCaller, input: SupplementalIntent) {
      if (!['direct','room'].includes(input.scope) || !isId(input.target) || !HEX64.test(input.messageId) || !isId(input.operationId) ||
          input.purpose!==(input.scope==="direct"?"chat":"room") || !Object.hasOwn(mimeCategories,input.contentType) ||
          !integer(input.bytes) || input.bytes>MAX) fail();
      const p=await (await ready()).createIntent(caller,Object.freeze({...input})) as SourceRecord;
      if (!p || !isUuid(p.mediaId) || !isUuid(p.objectId) || !integer(p.expiresAt) ||
          p.expiresAt<=now() || p.expiresAt>now()+300_000) fail();
      return {mediaId:p.mediaId,objectId:p.objectId,uploadProtocol:SUPPLEMENTAL_PROTOCOL,expiresAt:p.expiresAt};
    },
    async finalize(caller: SupplementalCaller, asset: SupplementalAsset, operationId: unknown, encoded: unknown) {
      if (!isId(operationId) || typeof encoded!=="string" || encoded.length>Math.ceil(MAX/3)*4 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length%4!==0) fail();
      const bytes=Buffer.from(encoded,"base64");
      if (!bytes.length || bytes.length>MAX || bytes.toString("base64")!==encoded) fail();
      const p=await (await ready()).finalizeBytes(caller,asset,operationId,bytes) as SourceRecord;
      if (!p || p.mediaId!==asset.mediaId || p.objectId!==asset.objectId || p.status!=="pending_security_scan") fail();
      return {mediaId:asset.mediaId,status:"pending_security_scan",uploadProtocol:SUPPLEMENTAL_PROTOCOL};
    },
    async inspect(caller: SupplementalCaller, asset: SupplementalAsset) {
      return artifact(await (await ready()).inspectSendable(caller,asset),asset);
    },
    async bindSend(tx: FirebaseFirestore.Transaction, caller: SupplementalCaller, plan: SupplementalSend) {
      if (!integer(plan.sentAtMs) || !integer(plan.deleteByMs) || plan.deleteByMs<=plan.sentAtMs ||
          plan.deleteByMs-plan.sentAtMs>4*60*60_000 || plan.sentAtMs>now() || now()-plan.sentAtMs>30_000) fail();
      // Runtime proof may involve external IO: check it BEFORE entering the
      // canonical transaction. This call uses only the already bound trusted
      // transaction adapter and its verified current Firestore authority.
      if(!adapter||now()>=readyUntil)fail();
      const deadline=await adapter.bindSuccessfulSendInTransaction(tx,caller,Object.freeze({...plan}));
      if(!integer(deadline)||deadline<=plan.sentAtMs||deadline>plan.deleteByMs)fail();
      return deadline;
    },
    async read(caller: SupplementalCaller, asset: SupplementalAsset, operationId: unknown,
        expected: SupplementalArtifact, deleteByMs: number, mediaSaver: boolean) {
      if (!isId(operationId) || !integer(deleteByMs) || deleteByMs<=now()) fail();
      const p=await (await ready()).readAttachment(caller,asset,operationId,deleteByMs,mediaSaver) as SourceRecord;
      if (!p || !Buffer.isBuffer(p.body) || !p.body.length || p.body.length>MAX ||
          p.mediaId!==asset.mediaId || p.objectId!==asset.objectId || p.generation!==expected.generation ||
          p.sha256!==expected.sha256 || createHash("sha256").update(p.body).digest("hex")!==expected.sha256 ||
          p.contentType!==expected.contentType || !integer(p.expiresAt) || p.expiresAt>deleteByMs ||
          p.expiresAt<=now()) fail();
      // Never forward a provider URL, token, credential or arbitrary metadata.
      return {uploadProtocol:SUPPLEMENTAL_PROTOCOL,contentBase64:p.body.toString("base64"),
        contentType:expected.contentType,category:expected.category,expiresAt:p.expiresAt,
        cacheControl:"private, no-store, max-age=0"};
    },
    async readyForSend() {await ready();},
    async tombstone(tx: FirebaseFirestore.Transaction, asset:{mediaId:string;objectId:string;ownerUid:string;purpose:"chat"|"room"}) {
      // Already authenticated/authorized by the canonical message deletion
      // path. The injected tx-only authority still proves exact eligibility.
      if(!adapter||!isUuid(asset.mediaId)||!isUuid(asset.objectId)||!isId(asset.ownerUid))fail();
      await adapter.tombstoneInTransaction(tx,asset);
    }
  });
}
export function supplementalRoute() {return createSupplementalRoute(bound);}
