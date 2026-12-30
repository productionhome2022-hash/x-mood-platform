import { hasActiveBiometricVerification } from "./biometric-verification";
import { MemberSocialLinks, canUpdateMemberSocialLinks, projectMemberSocialLinks } from "./member-social-links";

/** A member may edit only their own links and only after completing their profile.
 * Clearing links is always allowed; publishing non-empty links needs an active
 * server-owned biometric verification lease. */
export function canEditMemberSocialLinks(
  actorUid: string,
  memberUid: string,
  profileCompleted: boolean,
  links: MemberSocialLinks,
  biometricVerification: unknown,
  nowMs = Date.now(),
): boolean {
  return actorUid.length > 0 &&
    actorUid === memberUid &&
    profileCompleted &&
    canUpdateMemberSocialLinks(links, biometricVerification, memberUid, nowMs);
}

/** Link visibility is re-evaluated for every read; expiry/revocation hides them. */
export function canExposeMemberSocialLinks(
  profileCompleted: boolean,
  memberUid: string,
  biometricVerification: unknown,
  nowMs = Date.now(),
): boolean {
  return profileCompleted &&
    hasActiveBiometricVerification(biometricVerification, memberUid, nowMs);
}


const SOCIAL_LINK_PROVIDERS = new Set(["instagram", "x", "facebook", "whatsapp"]);

/**
 * One read-time privacy projection shared by profile and discovery. Only the
 * canonical stored links written by the member management callable are used;
 * cached/legacy approvedSocialLinks is not authority for publication.
 *
 * The owning member can manage their own hidden links while the existing
 * biometric lease is active. Other viewers never gain that exception (including
 * privileged roles). An absent or malformed hidden-link list cannot establish
 * public visibility; an explicit, valid list is required to show links.
 */
export function projectMemberSocialLinkAccess(
  data: Record<string, unknown>,
  memberUid: string,
  viewerUid: string,
  nowMs = Date.now(),
): { canManage: boolean; hiddenProviders: string[]; visibleLinks: MemberSocialLinks } {
  const eligible = canExposeMemberSocialLinks(data.profileCompleted === true, memberUid, data.biometricVerification, nowMs);
  const viewerPresent = typeof viewerUid === "string" && viewerUid.length > 0;
  const ownProfile = viewerPresent && viewerUid === memberUid;
  const rawHidden = data.hiddenSocialLinks;
  const isProvider = (value: unknown): value is string => typeof value === "string" && SOCIAL_LINK_PROVIDERS.has(value);
  const hiddenProviders = Array.isArray(rawHidden) ? [...new Set(rawHidden.filter(isProvider))] : [];
  const privacyValid = Array.isArray(rawHidden) && Array.from(rawHidden).every(isProvider);
  const controls = { canManage: eligible && ownProfile, hiddenProviders: ownProfile ? hiddenProviders : [] };
  if (!eligible || !viewerPresent) return { ...controls, visibleLinks: {} };
  const links = projectMemberSocialLinks(data.profileSocialLinks);
  if (ownProfile) return { ...controls, visibleLinks: links };
  if (!privacyValid) return { ...controls, visibleLinks: {} };
  return {
    ...controls,
    visibleLinks: Object.fromEntries(Object.entries(links).filter(([provider]) => !hiddenProviders.includes(provider))),
  };
}
