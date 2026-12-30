import { createDirectChatId } from "./direct-chat-id";
import { isMemberAccountInGoodStanding } from "./member-access";

function memberUid(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128 &&
    value.trim() === value && !/[\/\u0000-\u001f]/.test(value) && value !== "." && value !== "..";
}

/** The actual callable boundary verifies Firebase ID tokens. Do not treat an
 * anonymous or malformed identity as a private-chat member even if an old
 * member record happens to have the same UID. Account/email cycle policy is
 * checked independently through the server-owned membership document. */
export function isDirectMemberIdentity(token: unknown): boolean {
  if (!token || typeof token !== "object" || Array.isArray(token)) return false;
  const firebase = (token as Record<string, unknown>).firebase;
  if (!firebase || typeof firebase !== "object" || Array.isArray(firebase)) return false;
  const provider = (firebase as Record<string, unknown>).sign_in_provider;
  return typeof provider === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(provider) && provider.toLowerCase() !== "anonymous";
}

/** Never trust a client-selected chat ID or malformed stored participant list. */
export function exactDirectChatPeer(chatId: unknown, participantUids: unknown, uid: unknown): string | null {
  if (typeof chatId !== "string" || !/^[a-f0-9]{64}$/.test(chatId) || !memberUid(uid) ||
      !Array.isArray(participantUids) || participantUids.length !== 2 || !participantUids.every(memberUid) ||
      participantUids[0] === participantUids[1] || !participantUids.includes(uid)) return null;
  const peer = participantUids.find((p: string) => p !== uid);
  return peer && createDirectChatId(uid, peer) === chatId ? peer : null;
}

/** Mirrors the existing private-message send policy: both completed members,
 * good standing, same adult/minor category, no block in either direction. */
export function directChatMembersEligible(uid: unknown, peerUid: unknown, current: unknown, peer: unknown): boolean {
  if (!memberUid(uid) || !memberUid(peerUid) || uid === peerUid || !isMemberAccountInGoodStanding(current) || !isMemberAccountInGoodStanding(peer)) return false;
  const a = current as Record<string, unknown>, b = peer as Record<string, unknown>;
  if (a.profileCompleted !== true || b.profileCompleted !== true || !Number.isSafeInteger(a.age) || !Number.isSafeInteger(b.age) ||
      (a.age as number) < 16 || (a.age as number) > 120 || (b.age as number) < 16 || (b.age as number) > 120 ||
      ((a.age as number) < 18) !== ((b.age as number) < 18)) return false;
  return !(Array.isArray(a.blockedUids) && a.blockedUids.includes(peerUid)) &&
    !(Array.isArray(b.blockedUids) && b.blockedUids.includes(uid));
}
