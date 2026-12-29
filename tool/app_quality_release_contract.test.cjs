const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const legacyPath = "docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md";
const legacyRelease = "X-MOOD-PLATFORM-SUPREME-CONSTITUTION-20261221-APPROVED-05";
const frozenDraftPath = "docs/governance/drafts/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-29-DRAFT.md";
const frozenDraftBlob = "94cb5a5f9d1cf11b434e7d0c20b13c8e5999492b";
function resolvePointer(agents) {
  const fields = name => [...agents.matchAll(new RegExp("^\\*\\*" + name + ":\\*\\* ([^\\r\\n]+)$", "gm"))];
  const paths = fields("Supreme Constitution");
  const releases = fields("Release");
  assert.equal(paths.length, 1, "Exactly one canonical authority path");
  assert.equal(releases.length, 1, "Exactly one canonical authority release");
  const authority = { path: paths[0][1], version: releases[0][1] };
  if (authority.path === legacyPath && authority.version === legacyRelease) return { ...authority, mode: "legacy" };
  const m = authority.path.match(/^docs\/governance\/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-(\d{4}-\d{2}-\d{2})-APPROVED\.md$/);
  assert.ok(m, "Unknown/draft constitutional authority is not an operative path");
  assert.match(authority.version, /^X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-\d{8}-APPROVED-\d{3,}$/);
  assert.ok(authority.version.includes("-" + m[1].replace(/-/g, "") + "-APPROVED-"), "Path/release date mismatch");
  return { ...authority, mode: "approved" };
}
function blobSha(content) {
  const bytes = Buffer.from(content, "utf8");
  return createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
}
function productReadme(readme, constitution) {
  assert.notEqual(readme, constitution, "Approved-mode README must not mirror the constitution");
  assert.ok(readme.includes("X-MOOD PLATFORM"), "Official product name required");
  assert.doesNotMatch(readme, /^(?:#+ )?(?:المادة\s+\d|الباب\s+\d)|CONSTITUTIONAL_VERSION_IDENTITY_(?:START|END)|X-MOOD-PLATFORM-SUPREME-.*-APPROVED-|GitHub\s+Issue\s*#?102|mawda-app-2026|697303475139|MAWDDA?_PRODUCTION_/im, "README must not contain constitutional structure, operational records or protected production identifiers");
}
const authority = resolvePointer(read("AGENTS.md"));
const constitutionPath = authority.path;
test("canonical pointer fails closed on draft, duplicates, wrong release and dates", () => {
  const p = (file, version) => "**Supreme Constitution:** " + file + "\n**Release:** " + version;
  assert.equal(resolvePointer(p(legacyPath, legacyRelease)).mode, "legacy");
  const file = "docs/governance/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-29-APPROVED.md";
  const release = "X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-20261229-APPROVED-001";
  assert.equal(resolvePointer(p(file, release)).mode, "approved");
  assert.throws(() => resolvePointer(p(frozenDraftPath, release)));
  assert.throws(() => resolvePointer(p(file, legacyRelease)));
  assert.throws(() => resolvePointer(p(file, release.replace("20261229", "20261230"))));
  assert.throws(() => resolvePointer(p(file, release) + "\n" + p(file, release)));
  assert.throws(() => resolvePointer(p(legacyPath, release)));
});
if (authority.mode === "legacy") {
  // Before the authorized transition the original checks remain unchanged.
test("approved Constitution defines Web/PWA-first acceptance and preserves Production identity", () => {
  const constitution = read(constitutionPath);
  const releaseMatch = constitution.slice(0, 3000).match(/^\*\*معرّف الإصدار المعتمد:\*\*\s*([A-Z0-9-]+)\s*$/m);
  assert.ok(releaseMatch, "The current release identifier must be read from the Constitution header");
  const release = releaseMatch[1];
  for (const phrase of [
    "معتمد ونافذ",
    "بيئة الإنتاج الفعلية ومعرّفاتها ومواردها الأصلية",
    "إصلاح المنصة وواجهاتها وموقع الويب وPWA أولاً",
    "تُستأنف أعمال Android Native وiOS Native بعد اعتماد قبول الواجهة المتجاوبة",
    "XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED",
    "المبادئ التسعة عشر للتنفيذ المتوازي والإغلاق",
    "المزود نفسه هو الحاكم",
    "يتوقف العمل بالسياسة القائمة بكاملها",
    "الحظر النهائي للهوية السابقة وإزالة آثارها ومنع عودتها",
    "الحصرية المطلقة للهوية الحالية وحظر الهوية السابقة",
    "حظر التطبيقات والواجهات والشاشات والأصول السابقة",
    "الجرد الشامل والحذف والإزالة والاستبدال الإلزامي",
    "الاستثناءات التاريخية والقانونية والمعرفات التقنية المحمية",
    "منع العودة والاختبارات الحوكمية الإلزامية",
    "قبول الهوية والشاشات وإغلاق ملف الهوية السابقة",
    "يُحظر حظراً صريحاً ونهائياً",
    "حذف كل شعار أو رمز أو صورة أو أصل أو ملف أو نص أو مكوّن سابق",
    "HISTORICAL — NON-OPERATIVE — DO NOT USE FOR IMPLEMENTATION",
    release,
  ]) assert.ok(constitution.includes(phrase), "Missing constitutional requirement: " + phrase);
  assert.ok(constitution.includes("1:697303475139:ios:7be58cfe1ac9c4c23ed376"));
  assert.ok(constitution.includes("1:697303475139:android:0aad1a52d2276f273ed376"));
});

test("README and Constitution are byte-identical", () => {
  assert.equal(read("README.md"), read(constitutionPath));
});

test("approval timestamp is identical in the Constitution header and the dynamically located operative article", () => {
  const constitution = read(constitutionPath);
  const header = constitution.split("\n").slice(0, 30).join("\n");
  const articleHeadings = [...constitution.matchAll(/^## المادة (\d+):.*$/gm)];
  const sealPattern = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\s*\(UTC\).*?\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}\s*\(Asia\/Damascus\)/s;
  const sealSections = articleHeadings.map((heading, index) => constitution.slice(heading.index, articleHeadings[index + 1]?.index ?? constitution.length)).filter(section => sealPattern.test(section));
  assert.equal(sealSections.length, 1, "Exactly one current article must carry the approval seal");
  const headerPattern = /(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)\s*\(UTC\)\s*=\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})\s*\(Asia\/Damascus\)/;
  const articlePattern = /(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)\s*\(UTC\).*?(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})\s*\(Asia\/Damascus\)/s;
  const headerStamp = header.match(headerPattern);
  const articleStamp = sealSections[0]?.match(articlePattern);
  assert.ok(headerStamp, "Header must contain one paired seal");
  assert.ok(articleStamp, "The dynamically located approval article must contain one UTC/Damascus timestamp pair");
  assert.deepEqual(articleStamp.slice(1), headerStamp.slice(1));
});

test("verified Firebase Production identities and explicit iOS plist blocker are recorded without requesting identifiers", () => {
  const constitution = read(constitutionPath);
  const firebase = read("docs/FIREBASE_PROJECT_CONFIGURATION.md");
  assert.ok(constitution.includes("mawda-app-2026"));
  assert.ok(constitution.includes("1:697303475139:android:0aad1a52d2276f273ed376"));
  assert.ok(constitution.includes("1:697303475139:ios:7be58cfe1ac9c4c23ed376"));
  assert.ok(firebase.includes("mawda-platform-nonprod-2026"));
  assert.ok(firebase.includes("not a valid Production iOS configuration"));
  assert.ok(constitution.includes("Storage Bucket ID غير مثبت"));
});

test("Native repairs and production builds remain deferred until documented UI acceptance", () => {
  const constitution = read(constitutionPath);
  assert.ok(constitution.includes("لا يبدأ تعديل ملفات Android Native أو iOS Native قبل اجتياز بوابة قبول Web/PWA"));
  assert.ok(constitution.includes("لا ينفذ خلال فترة التأجيل أي Android Native build أو test"));
  assert.ok(constitution.includes("لا ينفذ خلال فترة التأجيل أي iOS Native build أو test"));
  assert.ok(constitution.includes("لا تعلن PASS دون دليل"));
});

} else {
  const constitution = read(constitutionPath);
  test("approved pointer resolves through committed authority and verifies exact source identities", () => {
    const resolved = JSON.parse(execFileSync("python3", ["scripts/verify_approved_adoption.py", "--resolve", "HEAD"], { cwd: root, encoding: "utf8" }));
    assert.equal(resolved.status, "approved-operative-pointer", "No candidate/draft or unverified pointer accepted");
    assert.equal(resolved.path, constitutionPath);
    assert.equal(resolved.version, authority.version);
    assert.equal(resolved.blob_sha, blobSha(constitution), "Working authority must equal committed authority");
    assert.match(resolved.main_sha, /^[0-9a-f]{40}$/);
    assert.ok(resolved.chapters > 0 && resolved.articles > 0 && resolved.definitions > 0 && resolved.references > 0);
    assert.equal(blobSha(read(frozenDraftPath)), frozenDraftBlob, "Frozen DRAFT-156 evidence must be preserved");
  });
  test("approved Constitution preserves Production identity and staged acceptance gates", () => {
    for (const phrase of [
      "Web/PWA أولاً، ثم Android Native بعد قبول Web/PWA، ثم iOS Native بعد قبول Android",
      "معرفات الإنتاج الحقيقية",
      "معرفاً لا يثبت أنه معرف إنتاجي حقيقي",
      "مزود البنية السحابية أو الخدمة الخارجية صاحب القرار",
      "ولا يعد إذن المزود تفويضاً مالياً",
      "يحظر اختلاق أي معرف",
      "يجب أن يفشل التدقيق أو يوقف البوابة المتأثرة",
      "ولا تعد الحالة SKIPPED أو PENDING أو NOT RUN أو BLOCKED نجاحاً",
      "فور صدور قرار الاعتماد الصريح وبدء نفاذ الدستور",
      "وإيقاف حجيتها التنفيذية عند النفاذ",
      "دون محو السجل السابق",
      "هوية العرض القديمة",
      "يُحظر اختصار الاسم",
      "ما لم يجر التحقق فعلياً",
      "أي فشل أو إلغاء أو تخطٍّ أو نتيجة مفقودة أو اختلاف SHA يمنع النشر",
      "mawda-app-2026",
      "697303475139",
      "1:697303475139:ios:7be58cfe1ac9c4c23ed376",
      "1:697303475139:android:0aad1a52d2276f273ed376",
      "1:697303475139:web:8869603bda6f1a3c3ed376",
      "https://x-mood-platform.web.app",
      "لم يثبت اسم أو معرف Bucket إنتاجي قابل للاستخدام",
      "غير مطابق للإعداد الإنتاجي الرسمي الكامل",
      "يحظر استخدام الملف الحالي في أي بناء أو إصدار iOS Production",
      "يظل التنفيذ الهندسي لتطبيق Android Native مجمداً",
      "يظل التنفيذ الهندسي لتطبيق iOS Native مجمداً",
      "وفتح المرحلة الثالثة بموافقة Super Owner الصريحة",
      "وصدور موافقة Super Owner الصريحة على فتح المرحلة الثانية",
    ]) assert.ok(constitution.includes(phrase), "Missing operative constitutional requirement: " + phrase);
  });
  test("README is product-only, independently checked after transition", () => {
    assert.ok(constitution.includes("يحظر بعد النفاذ نسخ الدستور أو مزامنة نصه"));
    assert.ok(constitution.includes("يحظر تضمين المحتوى التعريفي العام معرفات تقنية"));
    productReadme(read("README.md"), constitution);
    assert.throws(() => productReadme(constitution, constitution));
    assert.throws(() => productReadme("X-MOOD PLATFORM\nمعرف mawda-app-2026", constitution));
    assert.throws(() => productReadme("X-MOOD PLATFORM\n## المادة 21.1: الحوكمة", constitution));
  });
  test("approval decision is not conflated with the verified publication event", () => {
    const r = JSON.parse(execFileSync("python3", ["scripts/verify_approved_adoption.py", "--resolve", "HEAD"], { cwd: root, encoding: "utf8" }));
    assert.ok(r.approval_utc && r.approval_damascus && r.effect_condition);
    assert.equal(Date.parse(r.approval_utc), Date.parse(r.approval_damascus), "UTC/Damascus represent same decision");
    assert.ok(Number.isFinite(Date.parse(r.approval_utc)));
    assert.ok(constitution.includes(r.approval_utc) && constitution.includes(r.approval_damascus));
    // Publication evidence is enforced by the independent governance gate.
    // Do not fabricate an effective timestamp or declare product readiness here.
  });
}
