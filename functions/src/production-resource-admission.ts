// Pure fail-closed admission checks. No provider call, credential, or inferred bucket ID.
const PRODUCTION_PROJECT_ID = "mawda-app-2026";
const PRODUCTION_PROJECT_NUMBER = "697303475139";
type RuntimeEnv = Readonly<Record<string, string | undefined>>;

/** The trusted binding is an operator-controlled projection of the separately
 * approved actual resource register. It is not SDK default-bucket metadata.
 * Provision only after actual resource ownership/identity verification and
 * explicit approval. Until then the parameter remains empty. */
function requireVerifiedBucketName(
  configuredName: string, verifiedBinding: string, env: RuntimeEnv,
  sdkProjectId: string | undefined, provider: string, purpose?: string,
): string {
  const name = configuredName.trim();
  const runtimeProjects = [env.GCLOUD_PROJECT, env.GCP_PROJECT, env.GOOGLE_CLOUD_PROJECT, sdkProjectId]
    .filter((value): value is string => typeof value === "string" && value.length > 0);
  if (env.FIREBASE_CONFIG) {
    let cfg: unknown;
    try { cfg = JSON.parse(env.FIREBASE_CONFIG); } catch { throw new Error("MEDIA_BUCKET_UNVERIFIED"); }
    if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) throw new Error("MEDIA_BUCKET_UNVERIFIED");
    const fields = cfg as Record<string, unknown>;
    for (const key of ["projectId", "project_id"]) {
      if (fields[key] !== undefined) {
        if (typeof fields[key] !== "string") throw new Error("MEDIA_BUCKET_UNVERIFIED");
        runtimeProjects.push(fields[key] as string);
      }
    }
  }
  if (!name || !/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(name) ||
      name.includes("..") || name.split(".").some(part => !part || part.length > 63) ||
      /^\d+\.\d+\.\d+\.\d+$/.test(name) ||
      runtimeProjects.length === 0 || runtimeProjects.some(value => value !== PRODUCTION_PROJECT_ID)) {
    throw new Error("MEDIA_BUCKET_UNVERIFIED");
  }
  let binding: unknown;
  try { binding = JSON.parse(verifiedBinding); } catch { throw new Error("MEDIA_BUCKET_UNVERIFIED"); }
  if (!binding || typeof binding !== "object" || Array.isArray(binding)) throw new Error("MEDIA_BUCKET_UNVERIFIED");
  const record = binding as Record<string, unknown>;
  if (record.provider !== provider || (purpose !== undefined && record.purpose !== purpose) || record.projectId !== PRODUCTION_PROJECT_ID ||
      record.projectNumber !== PRODUCTION_PROJECT_NUMBER || record.bucketName !== name ||
      record.verified !== true || record.approved !== true ||
      typeof record.approvalRef !== "string" || !record.approvalRef.trim() ||
      typeof record.verificationRef !== "string" || !record.verificationRef.trim()) {
    throw new Error("MEDIA_BUCKET_UNVERIFIED");
  }
  return name;
}

/** Media and audit archive bindings are intentionally non-interchangeable. */
export function requireVerifiedMediaBucketName(
  configuredName: string, verifiedBinding: string, env: RuntimeEnv, sdkProjectId?: string,
): string {
  return requireVerifiedBucketName(configuredName, verifiedBinding, env, sdkProjectId, "firebase_storage");
}

export function requireVerifiedAuditArchiveBucketName(
  configuredName: string, verifiedBinding: string, env: RuntimeEnv, sdkProjectId?: string,
): string {
  try {
    return requireVerifiedBucketName(configuredName, verifiedBinding, env, sdkProjectId, "google_cloud_storage", "owner_audit_archive");
  } catch {
    throw new Error("AUDIT_ARCHIVE_BUCKET_UNVERIFIED");
  }
}

/** Deployment discovery may omit a trigger, but may never infer its bucket
 * from FIREBASE_CONFIG metadata. Runtime repeats the exact verification. */
export function verifiedMediaTriggerBucket(env: RuntimeEnv): string | null {
  try {
    return requireVerifiedMediaBucketName(env.x_mood_MEDIA_BUCKET_NAME ?? "", env.x_mood_MEDIA_BUCKET_VERIFIED_BINDING ?? "", env);
  } catch {
    return null;
  }
}
export function requireVerifiedMediaEventBucket(eventBucket: unknown, env: RuntimeEnv): string {
  const name = verifiedMediaTriggerBucket(env);
  if (!name || eventBucket !== name) throw new Error("LATE_MEDIA_EVENT_BUCKET_UNVERIFIED");
  return name;
}

/** Readback must prove the archive bucket's actual owning project before any
 * lease or object write. An account ID or name alone is not evidence. */
export function requireExactAuditArchiveBucketMetadata(metadata: unknown, name: string): void {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw new Error("AUDIT_ARCHIVE_BUCKET_IDENTITY_UNVERIFIED");
  const record=metadata as Record<string,unknown>;
  if (record.name !== name || String(record.projectNumber ?? "") !== PRODUCTION_PROJECT_NUMBER) throw new Error("AUDIT_ARCHIVE_BUCKET_IDENTITY_UNVERIFIED");
}

/** Pure route identity check ONLY. It does not authorize SDK/provider operations
 * or prove a loopback listener belongs to an isolated emulator. */
export function providerEmulatorRouteIdentityMatches(env: RuntimeEnv): boolean {
  const endpoint = /^127\.0\.0\.1:([1-9]\d{0,4})$/.exec(env.FIRESTORE_EMULATOR_HOST ?? "");
  if (!endpoint || Number(endpoint[1]) > 65535) return false;
  const projects = [env.GCLOUD_PROJECT, env.GCP_PROJECT, env.GOOGLE_CLOUD_PROJECT, env.FIREBASE_PROJECT, env.FIREBASE_PROJECT_ID]
    .filter((value): value is string => value !== undefined);
  if (env.FIREBASE_CONFIG !== undefined) {
    try {
      const cfg = JSON.parse(env.FIREBASE_CONFIG);
      if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) return false;
      for (const key of ["projectId", "project_id"]) {
        if (cfg[key] !== undefined) {
          if (typeof cfg[key] !== "string") return false;
          projects.push(cfg[key]);
        }
      }
    } catch { return false; }
  }
  return projects.length > 0 && projects.every(project => project === PRODUCTION_PROJECT_ID);
}

/** No verified same-process provider integration launcher exists. Even exact
 * routing, a loopback endpoint, or an isolation-looking environment flag does
 * not establish process/daemon isolation. Keep all provider emulator runtime
 * capabilities and writes unavailable until independently verified launch proof
 * is implemented for these specific call/ads/settlement paths. */
export function providerEmulatorSessionAvailable(env: RuntimeEnv): boolean {
  if (!providerEmulatorRouteIdentityMatches(env)) return false;
  return false; // Deliberate fail-closed interlock; never replace with an env flag.
}

/** Featured-ad HTTP/event sessions also require the Functions Emulator. */
export function featuredAdEmulatorSessionAvailable(env: RuntimeEnv): boolean {
  return env.FUNCTIONS_EMULATOR === "true" && providerEmulatorSessionAvailable(env);
}
