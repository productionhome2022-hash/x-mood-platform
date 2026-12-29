// Pure fail-closed admission checks. No provider call, credential, or inferred bucket ID.
const PRODUCTION_PROJECT_ID = "mawda-app-2026";
const PRODUCTION_PROJECT_NUMBER = "697303475139";
type RuntimeEnv = Readonly<Record<string, string | undefined>>;

/** The trusted binding is an operator-controlled projection of the separately
 * approved actual resource register. It is not SDK default-bucket metadata.
 * Provision only after actual resource ownership/identity verification and
 * explicit approval. Until then the parameter remains empty. */
export function requireVerifiedMediaBucketName(
  configuredName: string, verifiedBinding: string, env: RuntimeEnv,
  sdkProjectId?: string,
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
  if (record.provider !== "firebase_storage" || record.projectId !== PRODUCTION_PROJECT_ID ||
      record.projectNumber !== PRODUCTION_PROJECT_NUMBER || record.bucketName !== name ||
      record.verified !== true || record.approved !== true ||
      typeof record.approvalRef !== "string" || !record.approvalRef.trim() ||
      typeof record.verificationRef !== "string" || !record.verificationRef.trim()) {
    throw new Error("MEDIA_BUCKET_UNVERIFIED");
  }
  return name;
}

/** Existing featured ads evidence provider is local emulator-only. */
export function featuredAdEmulatorSessionAvailable(env: RuntimeEnv): boolean {
  const endpoint = /^127\.0\.0\.1:([1-9]\d{0,4})$/.exec(env.FIRESTORE_EMULATOR_HOST ?? "");
  return env.FUNCTIONS_EMULATOR === "true" && endpoint !== null && Number(endpoint[1]) <= 65535;
}
